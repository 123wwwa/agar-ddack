# Network protocol

The client and the game server talk over one WebSocket connection. Every message is binary and starts with a
`u8` packet id. The ids are defined in [`shared/protocol.js`](../shared/protocol.js), the server writes its
packets in [`server/src/packet/index.js`](../server/src/packet/index.js), and the client reads them in
[`client/src/game/protocol.js`](../client/src/game/protocol.js).

- Numbers are little-endian. `u8`, `u16`, `u32`, `i16` and `i32` are integers, `f32` and `f64` are floats.
- `string` is UTF-16LE text that ends with a `u16` zero.
- `color` is three `u8` values: red, green and blue.
- The server runs 20 ticks per second and sends one `UPDATE_NODES` packet per tick.

## Client to server

|  Id | Name       | Content                                                               | Meaning                                                                     |
| --: | ---------- | --------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| 255 | `CONNECT`  |                                                                       | First message. The server answers with `BORDER` and `IDENTITY`              |
| 250 | `AUTH`     | UTF-8 JSON `{"token", "visitorId"}`                                   | Signs in with a Firebase ID token. An empty token signs out                 |
|   0 | `SPAWN`    | nickname, UTF-16LE until the end of the message                       | Starts a game. `name[skin]` or `name[uid/skin]` selects a skin              |
|   1 | `SPECTATE` |                                                                       | Starts watching, or switches between the free view and the view of a player |
|  16 | `MOUSE`    | `f64` x, `f64` y                                                      | Position on the map that the cells move to                                  |
|  17 | `SPLIT`    |                                                                       | Splits every cell that is big enough                                        |
|  18 | `ACTION`   |                                                                       | Watches the next player                                                     |
|  21 | `EJECT`    |                                                                       | Ejects a bit of mass from every cell that is big enough                     |
|  99 | `CHAT`     | `u8` flags, `u32` recipient (only if `flags & 2`), text until the end | Sends a message to everybody, or only to the player with this public id     |
| 100 | `PING`     | `u8` type, `i32` x, `i32` y                                           | Marks a place on the map. The type is an index into `PING_TYPES`            |

`SPLIT`, `EJECT` and `ACTION` are carried out at most once per tick.

## Server to client

|  Id | Name                | Content                                                                                                  | Meaning                                                    |
| --: | ------------------- | -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
|  16 | `UPDATE_NODES`      | see below                                                                                                | Everything that changed in the visible part of the map     |
|  17 | `UPDATE_POSITION`   | `f32` x, `f32` y, `f32` zoom                                                                             | Camera of a spectator                                      |
|  21 | `DRAW_LINE`         | `i16` x, `i16` y                                                                                         | Draws a line from the cells of the player to this position |
|  32 | `ADD_NODE`          | `u32` node id                                                                                            | The player controls this node                              |
|  48 | `LEADERBOARD_TEXT`  | `u32` count, `string` per line                                                                           | Leaderboard with any text                                  |
|  49 | `LEADERBOARD_FFA`   | `u32` count, then `u32` node id, `u32` level, `string` name per player                                   | Leaderboard with players                                   |
|  50 | `LEADERBOARD_TEAMS` | `u32` count, `f32` share per team                                                                        | Leaderboard with teams                                     |
|  64 | `BORDER`            | `f64` left, `f64` top, `f64` right, `f64` bottom                                                         | Size of the map                                            |
|  97 | `IDENTITY`          | `u32` public id                                                                                          | The public id of this player                               |
|  98 | `PLAYER_STATS`      | `u32` experience, `u16` kills                                                                            | Result of the current game so far                          |
|  99 | `CHAT`              | `u8` flags, `color`, `u32` public id, `u32` account level, `string` name, `string` uid, `string` message | A chat message. `flags & 2` marks a direct message         |
| 100 | `PING`              | `u8` type, `i32` x, `i32` y, `color`, `u32` public id, `u32` account level, `string` name, `string` uid  | A marker on the map                                        |

### `UPDATE_NODES`

1. `u16` number of destroyed nodes, then for each of them `u32` id of the node that ate it (or 0) and `u32` id.
2. New and changed nodes until an id is 0:

   | Type     | Content                                               |
   | -------- | ----------------------------------------------------- |
   | `u32`    | id, or 0 at the end of the list                       |
   | `i16`    | x                                                     |
   | `i16`    | y                                                     |
   | `i16`    | radius                                                |
   | `color`  | color                                                 |
   | `u8`     | flags: 1 = spiked (virus), 2 = name follows, 4 = food |
   | `string` | name, only if `flags & 2`                             |

3. `u32` number of removed nodes, then their `u32` ids. This contains the destroyed nodes as well as those that
   are no longer visible.

A name is sent only when a node comes into view, so clients have to remember it. Food and viruses that do not
change are not repeated.

## Public ids

Players need an id to block each other and to send direct messages. The server derives it from the account, or
from the IP address of guests, with a keyed hash (`PUBLIC_ID_SECRET`). The address cannot be calculated from it.

## Limits

| What              | Limit                               | Otherwise                |
| ----------------- | ----------------------------------- | ------------------------ |
| Size of a message | 8 KB                                | the connection is closed |
| Messages          | 200 per second                      | the connection is closed |
| Chat              | 3 at once, then 1 per second        | the message is ignored   |
| Pings             | 3 at once, then 1 every 1.5 seconds | the ping is ignored      |
| Banned IP address |                                     | close code 1008          |
| Server is full    | `serverMaxConnections`              | close code 1013          |

## HTTP API

The master server offers a small JSON API next to the game servers. It is implemented in
[`server/src/web/app.js`](../server/src/web/app.js).

| Request                        | Meaning                                                                                                                     |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/servers`             | Game servers with their address, game mode and number of players                                                            |
| `GET /api/accounts/:uid`       | Experience, best game, number of games and kills of an account                                                              |
| `GET /api/accounts/:uid/games` | The last 20 games of an account                                                                                             |
| `GET /api/scoreboard`          | The best games of all time                                                                                                  |
| `GET /api/scoreboard/today`    | The best games of today                                                                                                     |
| `GET /api/skins`               | Names of the skins for everybody                                                                                            |
| `GET /api/skins/:uid`          | Names of the skins of an account                                                                                            |
| `POST /api/skins`              | Uploads a skin. Multipart form with `file` (WebP), `name` and `isPublic`; needs `Authorization: Bearer <Firebase ID token>` |
| `POST /api/reports`            | Reports a chat message: `{"publicId", "name", "message"}`                                                                   |
| `POST /api/suggestions`        | Sends a message to the operators: `{"content", "name", "visitorId"}`                                                        |
| `GET /skins/<name>.webp`       | Image of a skin. Skins of an account are in `/skins/<uid>/<name>.webp`                                                      |
