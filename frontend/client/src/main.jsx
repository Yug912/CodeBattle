import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import { ToastProvider } from './context/ToastContext';
import { FocusProvider } from './context/FocusContext';
import { ThemeProvider } from './context/ThemeContext';
import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import './index.css';

// A data router (one catch-all route around the existing <Routes> in App) so pages can block navigation with
// useBlocker, e.g. the challenge editor asking to save a draft before you leave.
const router = createBrowserRouter([
  {
    path: '*',
    element: (
      <ToastProvider>
        <AuthProvider>
          <SocketProvider>
            <FocusProvider>
              <App />
            </FocusProvider>
          </SocketProvider>
        </AuthProvider>
      </ToastProvider>
    ),
  },
]);

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ThemeProvider>
      <RouterProvider router={router} />
    </ThemeProvider>
  </StrictMode>,
);
