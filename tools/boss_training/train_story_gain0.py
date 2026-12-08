"""Add the opGain=0 slice to jie_story_pi.json.gz."""
import gzip
import json

import train_story_ai as t


def main():
    policy = t.train_gain(0)
    with gzip.open(t.OUT, "rt", encoding="utf-8") as f:
        data = json.load(f)
    for state, entry in policy.items():
        h0, p0, t0, h1, p1, t1 = state
        data[f"o0|{h0},{p0},{t0},{h1},{p1},{t1}"] = entry
    with gzip.open(t.OUT, "wt", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    print("merged", len(data))


if __name__ == "__main__":
    main()
