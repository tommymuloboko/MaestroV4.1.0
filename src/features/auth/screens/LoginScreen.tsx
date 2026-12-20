import { useState } from "react";
import { useNavigate, Navigate } from "react-router-dom";

import { notifications } from "@mantine/notifications";
import { IconCheck, IconX, IconGasStation, IconDatabase, IconChartBar, IconSettings } from "@tabler/icons-react";
import LoginForm from "../components/LoginForm";
import { useAuth } from "@/hooks/useAuth";
import { paths } from "@/routes/paths";
import "./login.css";

export default function LoginScreen() {
  const navigate = useNavigate();
  const { login, isAuthenticated } = useAuth();
  const [loading, setLoading] = useState(false);

  if (isAuthenticated) {
    return <Navigate to={paths.dashboard} replace />;
  }

  const handleLogin = async (values: { username: string; password: string }) => {
    setLoading(true);

    // Show loading notification
    const loadingId = notifications.show({
      id: 'login-loading',
      title: "Signing in...",
      message: "Authenticating with the server",
      color: "blue",
      loading: true,
      autoClose: false,
      withCloseButton: false,
    });

    try {
      await login(values);

      // Update notification to success
      notifications.update({
        id: loadingId,
        title: "Welcome back!",
        message: "You have been signed in successfully",
        color: "green",
        icon: <IconCheck size={18} />,
        loading: false,
        autoClose: 3000,
        withCloseButton: true,
      });

      navigate(paths.dashboard);
      return true;
    } catch (error) {
      const errorMessage = error instanceof Error
        ? error.message
        : "Invalid username or password";

      notifications.update({
        id: loadingId,
        title: "Login failed",
        message: errorMessage,
        color: "red",
        icon: <IconX size={18} />,
        loading: false,
        autoClose: 5000,
        withCloseButton: true,
      });
      return false;
    } finally {
      setLoading(false);
    }
  };


  const features = [
    ['Fuel Sales', IconGasStation], ['Tank Monitoring', IconDatabase],
    ['Reports & Analytics', IconChartBar], ['Station Operations', IconSettings],
  ] as const;
  return <main className="station-login">
    <svg className="login-ribbon" viewBox="0 0 1672 940" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="loginPink" x2="0" y2="1"><stop stopColor="#f7bcf4"/><stop offset=".55" stopColor="#ffafd9"/><stop offset=".74" stopColor="#fc1389"/><stop offset="1" stopColor="#d50062"/></linearGradient>
      </defs>
      <path d="M0 0H198Q-180 630 915 940H0Z" fill="url(#loginPink)"/>
      <path d="M0 0H195Q-130 630 826 940H0Z" fill="white" opacity=".23"/>
      <path d="M0 380Q115 821 812 940H0Z" fill="url(#loginPink)"/>
      <path d="M0 543Q180 835 778 940H0Z" fill="#e60071"/>
    </svg>
    <LoginForm onSubmit={handleLogin} loading={loading}/>
    <ul className="login-features">{features.map(([label,Icon])=>
      <li key={label}><Icon stroke={1.7}/>{label}</li>)}</ul>
  </main>;
}
