import { LANGUAGE_OPTIONS, setProfileLanguage, type SupportedLanguage, uiLabel, uiText, useUiLanguage } from '@/lib/i18n';
import { useState } from "react";
import { Navigate } from "react-router-dom";

import { notifications } from "@mantine/notifications";
import { IconCheck, IconX, IconGasStation, IconDatabase, IconChartBar, IconSettings } from "@tabler/icons-react";
import LoginForm from "../components/LoginForm";
import { useAuth } from "@/hooks/useAuth";
import { paths } from "@/routes/paths";
import { isCashierOnly } from "@/features/access/policy";
import "./login.css";

export default function LoginScreen() {
  const language=useUiLanguage();
  const { login, isAuthenticated, user } = useAuth();
  const [loading, setLoading] = useState(false);

  if (isAuthenticated) {
    return <Navigate to={isCashierOnly(user?.role) ? paths.posTerminal : paths.dashboard} replace />;
  }

  const handleLogin = async (values: { username: string; password: string }) => {
    setLoading(true);

    // Show loading notification
    const loadingId = notifications.show({
      id: 'login-loading',
      title: uiText('auth.signingIn'),
      message: uiText('auth.authenticating'),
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
        title: uiText('auth.welcomeBack'),
        message: uiText('auth.signedInSuccess'),
        color: "green",
        icon: <IconCheck size={18} />,
        loading: false,
        autoClose: 3000,
        withCloseButton: true,
      });

      return true;
    } catch (error) {
      const unreachable = error instanceof Error && error.message === "Failed to fetch";
      const errorMessage = unreachable
        ? "Check your connection and station server address. If both are correct, ask the station administrator to check the server."
        : error instanceof Error ? error.message : "Could not complete sign-in.";

      notifications.update({
        id: loadingId,
        title: unreachable ? uiText('ui.Cannot_reach_station_server') : uiText('auth.loginFailed'),
        message: uiLabel(errorMessage),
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
    <select className="login-language" aria-label={uiText('header.language')} value={language} onChange={e=>setProfileLanguage(e.target.value as SupportedLanguage)}>
      {LANGUAGE_OPTIONS.map(({value,nativeLabel})=><option key={value} lang={value} value={value}>{nativeLabel}</option>)}
    </select>
    <LoginForm onSubmit={handleLogin} loading={loading}/>
    <ul className="login-features">{features.map(([label,Icon])=>
      <li key={label}><Icon stroke={1.7}/>{uiLabel(label)}</li>)}</ul>
  </main>;
}
