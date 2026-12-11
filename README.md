# GamerChat

Created by:
- Alan Shirk
- Joseph Gafron

## Demo mode

Try the app without a `.env` file or a MongoDB database:

```
npm install && npm install --prefix client
npm run demo
```

This starts the server against a throwaway in-memory MongoDB (the first run downloads a MongoDB binary) seeded with demo accounts, plus the Vite client on http://localhost:3000. Log in with password `password123` as `alice@demo.test`, `bob@demo.test`, or `carol@demo.test`. Alice and Bob share the group "Raid Night" (Carol is not a member), and Bob and Carol have a private conversation. Data resets on every restart, and demo mode refuses to run with `NODE_ENV=production`. Use `npm run server:demo` to start only the server.

## About

GamerChat was made with a Model-View-Controller architecture and separates the frontend from the backend. The frontend, built with React and styled with custom CSS and Bootstrap, has multiple page components such as ProfilePage, ChatPage, and RegisterPage. Also it has a global navbar for easy navigation through our website. We used the react-bootstrap and react-toastify libraries to build a clean modern UI with error and success messages. State management is handled with the Redux Toolkit, which uses slices such as authSlice.js and usersApiSlice to manage authentication and API interactions efficiently. authSlice.js handles user login, logout, and session management, while usersApiSlice manages API calls related to user profiles and data fetching. 
    
We used js-cookie for handling JWT tokens, ensuring secure storage and retrieval of authentication tokens. The backend, implemented in Node.js with Express, manages user authentication, profile data, and real-time messaging via Socket.io. MongoDB is used as the database to store user information, messages, and other application data. Multer is used to handle profile picture uploading. Authentication middleware is implemented to protect routes, ensuring that only authenticated users can access pages of the application that contain user data. 

Vite is used as our build tool for React, which is a popular choice for current React development, allowing us to minify our frontend JavaScript code. For our testing framework, we used Jest. We also used Babel to convert our JavaScript code into a readable format for testing.

Our code is highly modularized and is separated into microservices to keep our code managable and adaptable.

We performed backend system tests, and some frontend feature and unit testing. We wrote 11 passing tests (4 on the backend, 7 on the frontend). We tested the Chat Page, Login Page, and Register Page. 

The frontend testing consisted of several page component tests. For the LoginPage we tested if it renders correctly, and whether or not the page gracefully handles errors when the login form is submitted without any data. For the ChatPage, we tested the Delete Chat and Clear Chat features. Finally, the RegisterPage was tested to check if the page correctly handles empty submitted forms, mismatching passwords, and if it renders the page correctly. 

Our system testing consisted of XSS Prevention, SQL Injection Prevention, a health check, and a nonexistent route check. Our tests mocked the database connection using 'jest.mock', and configured an Express application with custom logging middleware. The health check tests whether the server is running and if express is routing properly and sending data with a POST request. Lastly, our non-existent route test evaluates whether non-existent routes respond with the proper error (404). 
