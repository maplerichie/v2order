import torch
import numpy as np
from funasr import AutoModel

print("Loading Qwen3-ASR-1.7B model...")
device = "cpu"
print(f"Using device: {device}")

try:
    model = AutoModel(
        model="Qwen/Qwen3-ASR-1.7B",
        hub="hf",
        trust_remote_code=True,
        device=device
    )
    print("Model loaded successfully!")
    
    # Generate 1 second of silence at 16kHz
    silence = np.zeros(16000, dtype=np.float32)
    print("Running test inference...")
    res = model.generate(input=[silence])
    print("Inference successful! Result:")
    print(res)
except Exception as e:
    import traceback
    traceback.print_exc()
