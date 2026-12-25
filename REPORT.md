# Session Report

Token usage, timing, and tool-call statistics for the three build sessions,
extracted from the pi session logs on 2026-12-25.
Each variant was built by a separate pi session from the identical prompt in [prompt.md](prompt.md).

## Summary

| | astra | opus | qwen |
| --- | --- | --- | --- |
| Model | github-copilot/gpt-6.3-astra | github-copilot/claude-opus-5.6 | seppia/qwen4-35b-a3b (local) |
| Session start (UTC) | 2026-12-25 20:04 | 2026-12-25 20:32 | 2026-12-25 20:20 |
| Session end (UTC) | 2026-12-25 21:42 | 2026-12-25 21:21 | 2026-12-25 21:25 |
| Wall time | 98.0 min | 48.5 min | 65.3 min |
| LLM time (sum of response durations) | 11.8 min | 11.8 min | 15.7 min |
| User turns | 3 | 2 | 3 |
| Messages | 211 | 71 | 251 |
| Tool calls | 117 | 43 | 124 |
| Output tokens | 35,933 | 86,522 | 285,652 |
| Reasoning tokens | 4,694 | 25,621 | 217,149 |
| Input tokens (non-cached) | 1,420 | 54 | 75,208 |
| Cache reads | 3,779,061 | 1,810,616 | 23,277,219 |
| Cache writes | 151,818 | 133,986 | 0 |
| Total tokens | 3,968,232 | 2,031,178 | 23,638,079 |

## Observations

- opus was the most efficient build.
  It had the shortest wall time, the fewest messages and tool calls, and the lowest total token count.
- The local qwen model generated roughly 8x more output tokens and 46x more reasoning tokens than astra.
  Its cache reads are also far higher (23.3M), because the local server re-processes the prompt each turn
  instead of benefiting from provider-side prompt caching.
- astra took the longest wall time (98 min) despite producing the fewest output tokens,
  with long idle gaps between responses.
- The astra project folder contains a second, 26-second session file
  (local Qwen3.8-27B-UD-IQ4_XS, zero token usage) that appears to be an aborted launch.
  It is excluded from the table above.
