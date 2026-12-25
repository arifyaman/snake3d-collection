class Food {
  // Sample empty cells directly so even a nearly full board takes bounded time.
  static spawn(body) {
    const occupied = new Set(body);
    let skip = Math.floor(Math.random() * (CELLS - occupied.size));
    for (let cell = 0; cell < CELLS; cell++) {
      if (!occupied.has(cell) && skip-- === 0) return cell;
    }
    return null;
  }
}
