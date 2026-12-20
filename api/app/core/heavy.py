"""One memory-hungry job at a time. The server has 512 MB, and a reel render and
a photo cutout running together are more than it can hold."""

import threading

HEAVY = threading.Lock()
