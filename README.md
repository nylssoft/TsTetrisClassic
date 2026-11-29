# TsTetrisClassic

TsTetrisClassic is a browser-based Tetris game built with TypeScript and Vite. It ports the original JavaScript implementation from [MynaAPIServer](https://github.com/nylssoft/MynaAPIServer), preserving its Classic gameplay, keyboard and touch controls, scoring, levels, and high-score table.

## Playing

Choose **New game** to start. Use the left and right arrow keys to move, and the up arrow or `a` to rotate. The down arrow or space starts a fast drop; a different arrow key interrupts it. On touch devices, use the arrow controls or tap a piece to rotate and swipe down to drop.

Press `p` to pause, `h` to open help, or `l` to increase the level. The help button opens the server-provided instructions. High scores are loaded from `/api/tetris/highscore`; enter a name and press Enter after a qualifying game.

The game uses the portal's saved language and, when available, session to load slideshow backgrounds. If PIN or second-factor authentication is pending, it uses public backgrounds without redirecting to login.

## Development

Use Node.js 24. Run `npm ci` to install dependencies and `npm start` to start the Vite development server on port 8080. The live MynaAPIServer must be running at `http://localhost:5000`; Vite proxies `/api`, `/locale`, and `/images` requests there.

Run `npm run typecheck` to type-check the source and `npm run build` to generate the static site in `dist`. The build emits image files separately and does not include source maps or static high-score data.

Run `npm test` for focused regression checks of Classic spawning, collision, rotation, and line clearing.

Deploy the contents of `dist` under a same-origin path on stockfleth.eu. Keep `/api/tetris/highscore`, the `/api/pwdman` localization, slideshow, authentication and help endpoints, `/locale`, and server-hosted images available.

The **Build TsTetrisClassic** GitHub Actions workflow can be run manually to build the application and download the `dist` artifact.

## License and third-party notices

Copyright (c) 2026 Niels Stockfleth. Licensed under GPL-3.0-only; see [`LICENSE`](LICENSE) and [third-party notices](docs/third-party-notices.md) for the principal software libraries and build tools used by the project.
