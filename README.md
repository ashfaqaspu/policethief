# Police Thief (Chor Police) 🚔🦹

A production-grade multiplayer paper game built with React Native (Expo), Node.js, and Socket.IO. Experience the classic role-playing game where the King rules, the Police hunt, and the Thief hides!

## 🎮 Game Rules

*   **King (Shah)**: 1000 pts (Safe)
*   **Queen (Wazir)**: 750 pts (Safe)
*   **Police (Sepoy)**: 500 pts (If catch Thief correctly)
*   **Beggar**: 250 pts
*   **Thief (Chor)**: 0 pts (If caught) or 500 pts (If Police guesses wrong)

The Police must identify the Thief among the remaining players to claim their points.

## 🚀 Features

*   **Real-time Multiplayer**: Powered by Socket.IO
*   **Fair Distribution**: No player gets the same role twice in a row (Fairness algorithm)
*   **Matchmaking**: Automatic lobby creation for online play
*   **Expressive UI**: Modern animations, emoji reactions, and haptic feedback
*   **Cross-Platform**: iOS, Android, and Web support via Expo

## 🛠️ Tech Stack

*   **Frontend**: React Native, Expo, Reanimated
*   **Backend**: Node.js, TypeScript, Express, Socket.IO
*   **State**: Redux Toolkit / Context API
*   **Testing**: Jest, React Native Testing Library

## 📦 Installation

```bash
# Clone the repository
git clone https://github.com/ashfaqaspu/policethief.git
cd policethief

# Install dependencies
npm install

# Build shared packages
npm run build:shared
npm run build:engine
```

## 🏃 Running Locally

1.  **Start Backend**:
    ```bash
    npm run dev:backend
    ```
2.  **Start Frontend**:
    ```bash
    npm run dev:frontend
    ```

## 🏗️ Project Structure

*   `/backend`: Node.js server with Socket.IO
*   `/frontend`: Mobile application (React Native/Expo)
*   `/shared`: Common types and constants
*   `/game-engine`: Core gameplay logic and scoring

## 📄 License

MIT
