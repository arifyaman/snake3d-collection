# Snake 3D

Open `index.html` in a WebGL 2 browser, or run `npx serve .` from `snake3d/` and open the printed URL.
No build or package installation is required to play.
The browser needs an internet connection to load Three.js 0.188.0 and its rounded-box geometry from jsDelivr.
All artwork and sound are generated locally.

## Controls

| Action | Keyboard | Mouse or touch |
| --- | --- | --- |
| Start or play again | Enter or Space | Start Game or Play Again |
| Turn | Arrow keys or W, A (hold), S, D | Swipe anywhere off the buttons |
| Toggle autoplay | Tap A | Autoplay switch |
| Game speed | 1 for 1×, 2 for 50×, 3 for 100× | Select 1×, 50× or 100× below the board |
| Pause or resume | P or Esc | Pause or Resume |
| Toggle sound | M | Speaker button |
| Return to the menu | Pause first | Main menu on the pause or result screen |

**A has two roles.**
During manual play, tap A to switch on autoplay, or hold it for 140 ms to turn left.
Use the left arrow for an immediate left turn.
When autoplay is on, pressing A returns control immediately and other movement keys are ignored.
Switching modes clears buffered turns without resetting the round.

## Fast-forward

Choose 50× or 100× before starting, during play or while paused to enable autoplay at that speed.
The HUD shows the effective number of cells per second, up to 800 at 50× and 1,600 at 100×.
Choosing 1× returns to normal speed without disabling autoplay.
Turning off autoplay always restores 1× for manual play.

## Playing

Eat apples to grow and earn one point each.
Every three points, the snake gains one cell per second, starting at 8 and topping out at 16.
The game buffers two turns and rejects reversals.
Avoid the edges and your own body, or fill the 18 by 18 board to win.
Hiding the tab pauses the round.
The best score is saved in the browser's local storage when available.
Use the same server address or file location to keep the same storage context.

## Autoplay

The agent uses breadth-first search to find a route to the apple.
It simulates eating the apple, including growth, and checks whether the resulting head can still reach the tail.
During a fresh autonomous game it also preserves the snake's order along a Hamiltonian cycle, a loop visiting every cell once.
This lets it take forward shortcuts without passing the tail, or follow the loop when a shortcut would be unsafe.

If a manual handoff breaks cycle order, the agent searches the unrestricted grid and uses a flood fill to compare fallback moves by tail access, reachable space and repeated visits.
It resumes cycle protection when the body is back in order.
It cannot escape an already forced collision.
