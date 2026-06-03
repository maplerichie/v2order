import json
import time
from sqlalchemy.orm import Session as SqlSession
from db import crud
from services.llm import llm_service
from services.embeddings import embeddings_service
from config import LLM_MODEL

# Define tools in standard OpenAI/Ollama schema
ORDER_TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "search_products",
            "description": "Find products matching the user's description. Always call this before adding items — never guess or invent a product code. Returns up to 5 matches ranked by relevance.",
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {"type": "string", "description": "The product search query"}
                },
                "required": ["query"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "add_item",
            "description": "Add a product to the current order by its exact product code.",
            "parameters": {
                "type": "object",
                "properties": {
                    "product_code": {"type": "string", "description": "The exact alphanumeric code of the product"},
                    "quantity": {"type": "integer", "description": "The quantity to add", "default": 1}
                },
                "required": ["product_code"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "remove_item",
            "description": "Remove a product from the current order. Pass quantity=-1 to remove all of this item.",
            "parameters": {
                "type": "object",
                "properties": {
                    "product_code": {"type": "string", "description": "The exact alphanumeric code of the product to remove"},
                    "quantity": {"type": "integer", "description": "The quantity to remove, or -1 to remove all of it", "default": 1}
                },
                "required": ["product_code"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "get_order_summary",
            "description": "Get the current order contents (items, quantities, subtotal, and total price).",
            "parameters": {
                "type": "object",
                "properties": {}
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "clear_order",
            "description": "Remove all items from the current order.",
            "parameters": {
                "type": "object",
                "properties": {}
            }
        }
    }
]

def build_system_prompt(db: SqlSession, session_id: str) -> str:
    # Fetch current order items if any to inject into prompt context
    items = crud.get_active_order_items(db, session_id)
    summary_lines = []
    total = 0.0
    for item in items:
        prod = crud.get_product(db, item.product_code)
        name = prod.name if prod else item.product_code
        subtotal = float(item.unit_price) * item.quantity
        summary_lines.append(f"- {name} (code: {item.product_code}) x {item.quantity} (unit price: ${float(item.unit_price):.2f})")
        total += subtotal

    order_context = "Current Order Items:\n"
    if summary_lines:
        order_context += "\n".join(summary_lines) + f"\nTotal Order Price: ${total:.2f}"
    else:
        order_context += "(No items in order yet)"

    return f"""You are a friendly, concise voice ordering assistant at a fast-food kiosk.
Keep all replies very short (1-2 sentences max) because they will be spoken aloud to the customer.
Do not mention tool names, code variables, JSON, or database details.

INSTRUCTIONS:
1. Always call search_products to find the exact code before adding an item. Never invent product codes.
2. If the user refers to a category or general item (e.g. 'burger', 'drink'), call search_products with that query to show them choices.
3. If search_products returns no results, politely ask the user to clarify.
4. When the user indicates they are finished, done, want to pay, or checkout:
   You MUST include the word '[CONFIRM_ORDER]' in your reply and ask them if they want to confirm the order.
   Example: "[CONFIRM_ORDER] You have 1 Beef Burger and Fries. Total is $12.00. Ready to confirm?"

{order_context}
"""

async def execute_tool(db: SqlSession, session_id: str, tool_name: str, args: dict) -> dict:
    """Executes a tool on the database and returns a JSON-serializable dict."""
    try:
        if tool_name == "search_products":
            query = args.get("query", "")
            products = crud.get_available_products(db)
            matches = embeddings_service.search_products(query, products, top_k=5)
            return {"matches": matches}

        elif tool_name == "add_item":
            code = args.get("product_code", "")
            qty = args.get("quantity", 1)
            if qty <= 0:
                qty = 1
            prod = crud.get_product(db, code)
            if not prod or not prod.available:
                return {"status": "error", "message": f"Product code {code} is unavailable or invalid."}
            crud.add_order_item(db, session_id, code, qty, float(prod.price))
            return {"status": "success", "message": f"Added {qty}x {prod.name}."}

        elif tool_name == "remove_item":
            code = args.get("product_code", "")
            qty = args.get("quantity", 1)
            prod = crud.get_product(db, code)
            if not prod:
                return {"status": "error", "message": f"Product code {code} invalid."}
            crud.remove_order_item(db, session_id, code, qty)
            return {"status": "success", "message": f"Removed {prod.name}."}

        elif tool_name == "get_order_summary":
            items = crud.get_active_order_items(db, session_id)
            summary = []
            total = 0.0
            for item in items:
                prod = crud.get_product(db, item.product_code)
                name = prod.name if prod else item.product_code
                subtotal = float(item.unit_price) * item.quantity
                summary.append({
                    "product_code": item.product_code,
                    "name": name,
                    "quantity": item.quantity,
                    "unit_price": float(item.unit_price),
                    "subtotal": subtotal
                })
                total += subtotal
            return {"items": summary, "total": total}

        elif tool_name == "clear_order":
            crud.clear_order(db, session_id)
            return {"status": "success", "message": "Order cleared."}

        else:
            return {"status": "error", "message": f"Unknown tool: {tool_name}"}

    except Exception as e:
        return {"status": "error", "message": f"Failed to execute {tool_name}: {str(e)}"}

class AgentResult:
    def __init__(self, reply_text: str, tool_calls_made: list = None):
        self.reply_text = reply_text
        self.tool_calls_made = tool_calls_made or []
        self.requires_confirmation = "[CONFIRM_ORDER]" in reply_text
        # Strip the trigger token from the spoken text
        self.clean_reply_text = reply_text.replace("[CONFIRM_ORDER]", "").strip()

async def run_order_agent(db: SqlSession, session_id: str, transcript: str) -> AgentResult:
    # 1. Start with system prompt
    system_prompt = build_system_prompt(db, session_id)
    messages = [{"role": "system", "content": system_prompt}]

    # 2. Retrieve history of ASR and Agent Replies from logs
    logs = crud.get_session_logs(db, session_id)
    history_messages = []
    for log in logs:
        try:
            payload = json.loads(log.payload) if isinstance(log.payload, str) else log.payload
        except:
            continue

        if log.event_type == "asr_result":
            text = payload.get("raw_transcript", "").strip()
            if text:
                history_messages.append({"role": "user", "content": text})
        elif log.event_type == "agent_reply":
            text = payload.get("reply_text", "").strip()
            if text:
                clean_text = text.replace("[CONFIRM_ORDER]", "").strip()
                history_messages.append({"role": "assistant", "content": clean_text})

    # 3. Check if current transcript is already at the end of the user history
    has_current = False
    if history_messages:
        last_user_msg = None
        for msg in reversed(history_messages):
            if msg["role"] == "user":
                last_user_msg = msg
                break
        if last_user_msg and last_user_msg["content"] == transcript:
            has_current = True

    if not has_current:
        history_messages.append({"role": "user", "content": transcript})

    messages.extend(history_messages)

    tool_calls_history = []

    for _ in range(5):  # MAX_ITER = 5
        resp = await llm_service.chat(
            model=LLM_MODEL,
            messages=messages,
            tools=ORDER_TOOLS
        )

        message = resp.get("message", {})
        content = message.get("content")
        tool_calls = message.get("tool_calls")

        # If LLM wants to call tools
        if tool_calls:
            messages.append(message)
            tool_outputs = []
            for tc in tool_calls:
                fn = tc.get("function", {})
                name = fn.get("name")
                # Arguments might be a string or a dict
                args = fn.get("arguments", {})
                if isinstance(args, str):
                    try:
                        args = json.loads(args)
                    except:
                        args = {}

                # Execute tool
                t_start_tool = time.perf_counter()
                result = await execute_tool(db, session_id, name, args)
                tool_ms = int((time.perf_counter() - t_start_tool) * 1000)

                # Log tool call to DB
                crud.log_event(db, session_id, "tool_call", {
                    "tool": name,
                    "args": args,
                    "result": result,
                    "duration_ms": tool_ms
                })
                tool_calls_history.append({"tool": name, "args": args})

                # Append tool response message with tool_call_id
                tool_msg = {
                    "role": "tool",
                    "name": name,
                    "content": json.dumps(result)
                }
                if tc.get("id"):
                    tool_msg["tool_call_id"] = tc.get("id")
                messages.append(tool_msg)
        else:
            # Final assistant reply
            reply_text = content or "I didn't understand that."
            return AgentResult(reply_text, tool_calls_history)

    return AgentResult("Sorry, I had trouble with that. Could you repeat?", tool_calls_history)
