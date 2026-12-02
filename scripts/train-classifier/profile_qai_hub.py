"""
Optional: profile the classifier on a real Snapdragon NPU with Qualcomm AI Hub (free account + API token).
  pip install qai-hub && qai-hub configure --api_token <token>
  python profile_qai_hub.py "Samsung Galaxy S25 (Family)"
LiteRT compiles the bundled .tflite for the NPU on-device (JIT), so this step only tells you latency
and whether every op runs on the Hexagon NPU — it is not required to ship.
"""
import sys

import qai_hub as hub

device = hub.Device(sys.argv[1] if len(sys.argv) > 1 else "Samsung Galaxy S25 (Family)")
job = hub.submit_profile_job(model="out/dhan_classifier.tflite", device=device, options="--compute_unit npu")
print("Profile job:", job.url)
