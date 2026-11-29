import { ThemeProvider } from './theme/ThemeProvider';
import { ToastProvider } from './components/feedback/ToastProvider';
import { RouterProvider } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext';
import { router } from './router';

export default function App() {
  return <ThemeProvider><ToastProvider><AuthProvider><RouterProvider router={router} /></AuthProvider></ToastProvider></ThemeProvider>;
}
