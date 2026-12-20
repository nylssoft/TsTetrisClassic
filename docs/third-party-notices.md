# Third-Party Notices

This document lists the principal third-party software used by TsTetrisClassic. The
direct and transitive npm dependencies and their reported license metadata are
recorded in [`package-lock.json`](../package-lock.json). Review upstream licenses
and notices when redistributing dependencies or build artifacts.

## Client library

| Component | Use | License |
| --- | --- | --- |
| [Bootstrap](https://getbootstrap.com/) | Client interface styling | [MIT License](https://github.com/twbs/bootstrap/blob/main/LICENSE) |

## Build tools

| Component | Use | License |
| --- | --- | --- |
| [TypeScript](https://www.typescriptlang.org/) | Type-checks the client | [Apache License 2.0](https://github.com/microsoft/TypeScript/blob/main/LICENSE.txt) |
| [Vite](https://vite.dev/) | Development server and production bundler | [MIT License](https://github.com/vitejs/vite/blob/main/packages/vite/LICENSE.md) |

## Original implementation

The gameplay, styles, images, and portal integration are derived from the
Tetris implementation in [MynaAPIServer](https://github.com/nylssoft/MynaAPIServer):
`APIServer/wwwroot/js/tetris/tetris.js`, `APIServer/wwwroot/css/tetris/tetris.css`,
the common JavaScript helpers, and `APIServer/wwwroot/images/buttons`.
MynaAPIServer is copyright Niels Stockfleth and distributed under the
[GNU General Public License](https://github.com/nylssoft/MynaAPIServer/blob/master/LICENSE).

For the license applying to TsTetrisClassic itself, see [`LICENSE`](../LICENSE).
