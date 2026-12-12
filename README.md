# GamerChat

A real-time chat app for gamers: direct messages, group chats, and user profiles, built with React and TypeScript on the front end and Node.js, Express, Socket.IO, and MongoDB on the back end.

Created by Alan Shirk and Joseph Gafron.

## Features

- **Accounts:** register, log in, and log out. Sessions use an httpOnly JWT cookie.
- **Direct messages:** start a chat with any user; messages arrive live without refreshing.
- **Group chats:** create a group with other users and chat with everyone in it. Members added later start receiving messages immediately.
- **Friends:** send, accept, decline, and cancel friend requests, see your friends list, and message a friend in one click. New requests and acceptances show up live, with a count of waiting requests in the navigation bar.
- **Profiles:** edit your display name, contact details, bio, and profile picture. Renaming keeps your message history.
- **Delete a chat:** hide a direct or group conversation's history for yourself; the other participants keep theirs.

## Quick start (demo mode)

Try the app without a database or any configuration:

```sh
npm install
npm install --prefix client
npm run demo
```

This starts the API server against a throwaway in-memory MongoDB, then opens the app at http://localhost:3000. The first run downloads a MongoDB binary, which can take a minute.

Log in with password `password123` as any of these demo users:

| User  | Email             | Set up for testing                                   |
| ----- | ----------------- | ---------------------------------------------------- |
| alice | `alice@demo.test` | In the group "Raid Night" with bob; friends with bob; has a friend request from carol |
| bob   | `bob@demo.test`   | Has a profile picture; chats with alice and carol; friends with alice and carol |
| carol | `carol@demo.test` | Not in "Raid Night"; has a private chat with bob; sent alice a friend request |

Open two browser profiles (or a normal and a private window) and log in as different users to see messages arrive live. Demo data resets every time the server restarts, and demo mode refuses to run with `NODE_ENV=production`. Use `npm run server:demo` to start only the server.

## Running with your own database

Requirements: Node.js 20 or newer and a MongoDB database (local or hosted, such as MongoDB Atlas).

1. Install dependencies:

   ```sh
   npm install
   npm install --prefix client
   ```

2. Create a `.env` file in the repository root:

   ```sh
   DB_CONNECTION=mongodb://127.0.0.1:27017/gamerchat
   JWT_SECRET=replace-with-a-long-random-string
   ```

3. Start the API server and the client together:

   ```sh
   npm run dev
   ```

   The client runs at http://localhost:3000 and the API at http://localhost:4000. In development, Vite forwards `/api` and `/socket.io` requests to the API server, so the browser only ever talks to port 3000.

The server refuses to start if `DB_CONNECTION` or `JWT_SECRET` is missing, or if it can't reach the database.

### Configuration

| Variable        | Required | Description |
| --------------- | -------- | ----------- |
| `DB_CONNECTION` | Yes      | MongoDB connection string. |
| `JWT_SECRET`    | Yes      | Secret used to sign login tokens. Use a long random value and keep it private. |
| `PORT`          | No       | Port for the API server (default `4000`). |
| `NODE_ENV`      | No       | `production` serves the built client and marks cookies `Secure`. `development` includes error details and stack traces in API error responses; any other value hides them. |

## Production

```sh
npm run build:server            # compiles the server to server/dist
npm run build --prefix client   # type-checks and builds the client to client/dist
NODE_ENV=production npm start   # run from the repository root
```

In production a single Express server serves the built client, the REST API, and Socket.IO on the same origin, so no CORS setup is needed. The login cookie is marked `Secure`, so serve the app over HTTPS. On Heroku, the `heroku-postbuild` script runs both builds automatically.

## Scripts

Run these from the repository root.

| Script                         | What it does |
| ------------------------------ | ------------ |
| `npm run demo`                 | Server with an in-memory demo database, plus the client |
| `npm run dev`                  | Server (restarts on changes) plus the client, using your `.env` |
| `npm run server`               | Only the API server, restarting on changes |
| `npm run client`               | Only the client dev server |
| `npm test`                     | All tests (`npm run test:server` or `npm run test:client` runs one side) |
| `npm run test:coverage`        | All tests with a coverage report in `coverage/` |
| `npm run typecheck`            | TypeScript checks for the server and client |
| `npm run lint --prefix client` | ESLint for the client |
| `npm run build:server`         | Compile the server for production |
| `npm start`                    | Run the compiled server |

## How it works

### Project layout

```
client/                   React + TypeScript app (Vite)
  src/pages/              Home, Login, Register, Chat, Friends, Profile
  src/components/         Chat controls, message list, modals, header
  src/slices/             Redux Toolkit state and RTK Query API endpoints
  src/hooks/useSocket.ts  Receives live messages
server/                   Node.js + Express + TypeScript API
  server.ts               Entry point: checks config, connects to MongoDB, listens
  app.ts                  Builds the Express app and Socket.IO server
  routes/, controllers/   REST endpoints
  models/                 Mongoose models: User, Message, Group, Friendship
  middleware/             Authentication, error handling, uploads
  socket.ts               Socket.IO authentication and rooms
  realtime.ts             Broadcasts saved messages to the right users
  demo/                   Demo mode and seed data
```

### Sending and receiving messages

Messages are always sent through the REST API, never over the socket:

1. The client sends `POST /api/messages` (or `POST /api/groups/:groupId/message`).
2. The server identifies the sender from their login cookie, validates the message, and saves it to MongoDB.
3. Only after it's saved, the server broadcasts the stored message over Socket.IO to the recipient (or every group member) and to the sender's other open tabs.

The socket is receive-only. When a user connects, the server checks their login cookie and puts the connection in a private room for that user plus a room for each of their groups, so the client never has to join anything. Every live message carries its database ID, which lets the client ignore duplicates.

### Security

- Every API route except register, login, and logout requires a valid login cookie, and so does the socket connection.
- The server always identifies the user from the login cookie, never from anything in the request, so users can only read, send, or change their own messages.
- Friend requests can only be accepted or declined by the person they were sent to, and only cancelled by the person who sent them.
- Group routes only work for members. Non-members get the same "not found" response as for a group that doesn't exist.
- Other users' profiles only expose display names and profile pictures, and password hashes are never returned by any query.
- Display names are unique regardless of case, so nobody can impersonate another user by picking the same name.
- Request fields are checked to be plain strings or valid IDs before they reach the database, which blocks MongoDB operator injection.
- Error responses never include internal details or stack traces unless `NODE_ENV=development`.
- React escapes message text, so HTML in a message is shown as text, not run.

### API

All routes are under `/api`. Routes marked 🔒 require login.

| Method | Path                        |    | Description |
| ------ | --------------------------- | -- | ----------- |
| POST   | `/users`                    |    | Register |
| POST   | `/users/auth`               |    | Log in (sets the login cookie) |
| POST   | `/users/logout`             |    | Log out |
| GET    | `/users`                    | 🔒 | List users (IDs and display names) |
| GET    | `/users/profile`            | 🔒 | Your profile |
| PUT    | `/users/profile`            | 🔒 | Update your profile (multipart form, for the picture) |
| GET    | `/users/user/:displayName`  | 🔒 | Another user's public profile |
| GET    | `/messages/:displayName`    | 🔒 | Your direct messages (`displayName` must be yours) |
| POST   | `/messages`                 | 🔒 | Send a direct message |
| POST   | `/messages/seen`            | 🔒 | Mark messages sent to you in a conversation as seen |
| POST   | `/messages/delete`          | 🔒 | Hide a direct conversation for yourself |
| POST   | `/messages/clear`           | 🔒 | Permanently delete a direct conversation for both people |
| GET    | `/groups`                   | 🔒 | Your groups |
| POST   | `/groups`                   | 🔒 | Create a group (you are always a member) |
| GET    | `/groups/:id`               | 🔒 | A group you belong to |
| PUT    | `/groups/:id/add-user`      | 🔒 | Add a user to a group you belong to |
| GET    | `/groups/:groupId/messages` | 🔒 | A group's messages |
| POST   | `/groups/:groupId/message`  | 🔒 | Send a group message |
| POST   | `/groups/:groupId/delete`   | 🔒 | Hide a group's history for yourself |
| GET    | `/friends`                  | 🔒 | Your friends, plus incoming and sent requests |
| POST   | `/friends/requests`         | 🔒 | Send a friend request by display name (accepts theirs if they already asked you) |
| POST   | `/friends/requests/:requestId/accept`  | 🔒 | Accept a request sent to you |
| POST   | `/friends/requests/:requestId/decline` | 🔒 | Decline a request sent to you |
| DELETE | `/friends/requests/:requestId` | 🔒 | Cancel a request you sent |
| DELETE | `/friends/:userId`          | 🔒 | Remove a friend |

## Testing

```sh
npm test
```

**Server** (`server/__tests__`):
- Integration tests run the real app against an in-memory MongoDB seeded with the demo data. They log in over HTTP, connect real Socket.IO clients, and check that messages are saved before they're delivered live, that group messages reach only members (including new groups and members added later), that deleting a chat hides it only for the user who deleted it, and the full friend request flow (including who may accept, decline, or cancel, live notifications, and friendships surviving a rename).
- Authorization tests check that users can only read and change their own conversations, that private fields and password hashes are never returned, that group routes require membership, that display names are unique, and that MongoDB operator injection is rejected.
- Socket tests check that connections require a valid login cookie, that each socket joins only its own rooms, and that anything clients emit is ignored.
- System tests check that every protected route requires a login, that error responses don't leak internals, and that the server refuses to start without its settings or a reachable database.

**Client** (`client/src/tests`):
- ChatPage: live messages appear, duplicates are shown once, failed sends show an error and keep the typed text, and deleting direct and group chats calls the right endpoint.
- FriendsPage: friends and requests are listed, each action calls the right endpoint, errors appear next to the field, removing a friend asks for confirmation, and Message opens the chat.
- MessageList: HTML in message text and sender names is shown as text, never rendered (XSS).
- LoginPage, RegisterPage, and ProfilePage: rendering, form submission, and error handling.

## Known limitations

- **No leaving groups:** "Delete Chat" on a group hides its history but keeps you in the group.
- **"Clear Messages" is local only:** the chat menu's "Clear Messages" only empties the view; the messages come back when you reopen the chat or reload. Use "Delete Chat" to remove a conversation for yourself.
- **Profile visibility isn't enforced:** the "Visibility" setting is saved but doesn't change anything; other users only ever see your display name and picture.
- **No pagination:** all of a user's messages load at once.
- **Messaging isn't limited to friends:** anyone can start a direct message with anyone, and friends are a list of people you know rather than a privacy setting.
- **No unread indicators:** new messages in chats you don't have open aren't highlighted.

## License

[MIT](LICENSE)
