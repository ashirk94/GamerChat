# GamerChat

[![CI](https://github.com/ashirk94/GamerChat/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/ashirk94/GamerChat/actions/workflows/ci.yml)

A real-time chat app for gamers: direct messages, group chats, and user profiles, built with React and TypeScript on the front end and Node.js, Express, Socket.IO, and MongoDB on the back end.

Created by Alan Shirk and Joseph Gafron.

![Chat with an online friend, a reaction, and a reply](docs/chat.png)

![Forum threads filtered by category, skill level, and game type](docs/forum.png)

## Features

- **Accounts:** register, log in, and log out. Sessions use an httpOnly JWT cookie.
- **Password reset:** "Forgot password?" emails a single-use link that expires after an hour. Resetting signs you out everywhere.
- **Usernames and friend codes:** every account has a unique `@username` and a shareable friend code (like `KR7M-4TXA`) that you can copy or reset. Add friends by typing: matching profiles pop up as you type, or paste a code, username, or display name and send.
- **Friends:** send, accept, decline, and cancel friend requests, see your friends list, and message a friend in one click. New requests and acceptances show up live, with a count of waiting requests in the navigation bar.
- **Forum:** a place to find people to play with and talk about games. Post in Looking for Group, Game Talk, or General, tag posts with a game, a skill level, and the types of games involved, and filter or search by any of them. The Players tab groups everyone under their skill level and can be filtered by the kinds of games they play. Reply to threads and delete your own posts and replies.
- **Live extras:** friends show a green dot when they're online, "typing…" appears while someone writes to you, and you can react to messages with emoji and reply to a specific message (the quote shows above your reply).
- **Direct messages:** chat with your friends; messages arrive live without refreshing. You can only message friends, though old conversations stay readable after unfriending.
- **Group chats:** create a group with your friends and chat with everyone in it. The group page lists members; any member can add their friends, the owner can rename the group and remove members, and anyone can leave (ownership passes on, and the last member to leave deletes the group).
- **Public profiles:** every user has a profile page at `/u/<name>` with friend actions. Your visibility setting decides who sees your full name, bio, and location: everyone (Public), friends (Friends Only), or nobody (Private). Email and phone are never shown.
- **Your profile:** edit your display name, contact details, bio, visibility, profile picture, skill level, and the types of games you play (these show up in the forum; private profiles are left out of the Players tab). Renaming keeps your message history and friendships.
- **Delete a chat:** hide a direct or group conversation's history for yourself; the other participants keep theirs.

## Quick start (demo mode)

Try the app without a database or any configuration:

```sh
npm install
npm install --prefix client
npm run demo
```

This starts the API server against a local demo MongoDB (downloaded automatically, nothing to install) and the client. Open http://localhost:3000 in your browser. The first run downloads a MongoDB binary, which can take a minute.

Log in with password `password123` as any of these demo users:

| User | Email | Set up for testing |
| ---- | ----- | ------------------ |
| Karim Haddad | `karim@demo.test` | Owns the group "Raid Night"; friends with Camila, Imani, and Connor; has a friend request from Jiwoo |
| Camila Reyes | `camila@demo.test` | In "Raid Night"; friends with Karim, Jiwoo, and Arjun |
| Jiwoo Kim | `jiwoo@demo.test` | "Friends Only" profile; private chat with Camila; sent Karim a friend request |
| Arjun Mehta | `arjun@demo.test` | "Private" profile; friends with Camila; sent Imani a friend request |
| Imani Brooks | `imani@demo.test` | Friends with Karim and Hannah; not in "Raid Night" yet |
| Connor Walsh | `connor@demo.test` | Friends with Karim; has a friend request from Hannah |
| Hannah Becker | `hannah@demo.test` | Beginner; friends with Imani; started a forum thread about co-op horror |

Every demo user has a profile picture (AI-generated portraits, so no real people are shown).

Each demo user has a username and friend code, printed when the server starts, so you can try adding friends by code. Karim can message Camila, Imani, and Connor but not Arjun, since they aren't friends. Password reset emails aren't sent in demo mode; the reset link is printed in the server's console instead.

Open two browser profiles (or a normal and a private window) and log in as different users to see messages arrive live. Demo data is saved in `.demo-data/`, so it survives restarts; run `npm run demo:reset` to start over from the seed. Demo mode refuses to run with `NODE_ENV=production`. Use `npm run server:demo` to start only the server.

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
| `APP_URL`       | In production | The site's public address, used for links in emails (default `http://localhost:3000`). It's never taken from the request, so links can't be pointed at another site. |
| `SMTP_HOST`     | To send email | Mail server for password reset emails. Without it, emails are printed to the server console instead. |
| `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` | No | Mail server port (default `587`), `true` for TLS on connect, and login. |
| `MAIL_FROM`     | No       | Sender address for emails (default `GamerChat <no-reply@gamerchat.local>`). |

## Production

```sh
npm run build                  # compiles the server to server/dist and builds the client to client/dist
NODE_ENV=production npm start   # run from the repository root
```

In production a single Express server serves the built client, the REST API, and Socket.IO on the same origin, so no CORS setup is needed. The login cookie is marked `Secure`, so serve the app over HTTPS. On Heroku, the `heroku-postbuild` script runs the build automatically.

## Scripts

Run these from the repository root.

| Script                         | What it does |
| ------------------------------ | ------------ |
| `npm run demo`                 | Server with a local demo database (seeded users, friends, messages, saved in `.demo-data/`), plus the client |
| `npm run demo:watch`           | Same, but the server restarts when its code changes (the client already hot reloads) |
| `npm run demo:reset`           | Deletes the saved demo data so the next start reseeds |
| `npm run dev`                  | Server (restarts on changes) plus the client, using your `.env` and a real MongoDB |
| `npm run server:demo`          | Only the demo API server |
| `npm run server`               | Only the API server, restarting on changes |
| `npm run client`               | Only the client dev server |
| `npm run build`                | Compile the server and build the client for production |
| `npm start`                    | Run the compiled production server |
| `npm test`                     | All tests (`npm run test:server` or `npm run test:client` runs one side) |
| `npm run test:coverage`        | All tests with a coverage report in `coverage/` |
| `npm run typecheck`            | TypeScript checks for the server and client |
| `npm run lint --prefix client` | ESLint for the client |

## How it works

### Project layout

```
client/                   React + TypeScript app (Vite)
  src/pages/              Home, Login, Register, Forgot/Reset password, Chat, Friends,
                          public profiles, group details, your Profile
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
- Direct messages are only accepted between friends, and you can only put your friends in a group.
- Group routes only work for members. Non-members get the same "not found" response as for a group that doesn't exist. Only the owner can rename a group or remove members.
- Other users only see your display name and picture, plus your full name, bio, and location if your visibility setting allows. Email, phone, and password hashes are never returned for other users.
- Password reset links are random, single-use, expire after an hour, and only their hashes are stored. "Forgot password?" answers the same way whether or not an account exists, and a reset signs out every existing session.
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
| GET    | `/users/user/:displayName`  | 🔒 | Another user's profile, as their visibility setting allows, plus your relationship to them |
| POST   | `/users/forgot-password`    |    | Email a password reset link (same response whether or not the account exists) |
| POST   | `/users/reset-password`     |    | Set a new password with a reset token |
| GET    | `/messages/:displayName`    | 🔒 | Your direct messages (`displayName` must be yours) |
| POST   | `/messages`                 | 🔒 | Send a direct message (friends only) |
| POST   | `/messages/seen`            | 🔒 | Mark messages sent to you in a conversation as seen |
| POST   | `/messages/delete`          | 🔒 | Hide a direct conversation for yourself |
| POST   | `/messages/clear`           | 🔒 | Permanently delete a direct conversation for both people |
| GET    | `/groups`                   | 🔒 | Your groups |
| POST   | `/groups`                   | 🔒 | Create a group with your friends (you are always a member) |
| GET    | `/groups/:id`               | 🔒 | A group you belong to: name, owner, and members |
| PATCH  | `/groups/:id`               | 🔒 | Rename a group (owner only) |
| PUT    | `/groups/:id/add-user`      | 🔒 | Add one of your friends to a group you belong to |
| DELETE | `/groups/:id/members/:userId` | 🔒 | Remove a member (owner only) |
| POST   | `/groups/:id/leave`         | 🔒 | Leave a group |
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
- Integration tests run the real app against an in-memory MongoDB seeded with the demo data. They log in over HTTP, connect real Socket.IO clients, and check that messages are saved before they're delivered live, that group messages reach only members (including new groups and members added later), that deleting a chat hides it only for the user who deleted it, the full friend request flow (including who may accept, decline, or cancel, live notifications, and friendships surviving a rename), friends-only messaging, profile visibility, group management (owner-only actions, ownership passing on, and removed members losing access immediately), and password reset (single-use and expiring links, no account enumeration, and old sessions signed out).
- Authorization tests check that users can only read and change their own conversations, that private fields and password hashes are never returned, that group routes require membership, that display names are unique, and that MongoDB operator injection is rejected.
- Socket tests check that connections require a valid login cookie, that each socket joins only its own rooms, and that anything clients emit is ignored.
- System tests check that every protected route requires a login, that error responses don't leak internals, and that the server refuses to start without its settings or a reachable database.

**Client** (`client/src/tests`):
- ChatPage: live messages appear, duplicates are shown once, failed sends show an error and keep the typed text, and deleting direct and group chats calls the right endpoint.
- ChatPage also checks that conversations with people who aren't friends show why you can't reply.
- FriendsPage: friends and requests are listed, each action calls the right endpoint, errors appear next to the field, removing a friend asks for confirmation, and Message opens the chat.
- Public profile, group details, and password reset pages: the actions each relationship or role allows, hidden details, and form checks.
- MessageList: HTML in message text and sender names is shown as text, never rendered (XSS).
- LoginPage, RegisterPage, and ProfilePage: rendering, form submission, and error handling.

## Known limitations

- **"Clear Messages" is local only:** the chat menu's "Clear Messages" only empties the view; the messages come back when you reopen the chat or reload. Use "Delete Chat" to remove a conversation for yourself.
- **No pagination:** all of a user's messages load at once.
- **No rate limiting:** login and password reset requests aren't rate-limited yet, so add limits before exposing the app publicly.
- **No unread indicators:** new messages in chats you don't have open aren't highlighted.
