import { useState } from "react";
import { useNavigate, Navigate, Link } from "react-router-dom";
import { Box, Button, Paper, Text } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconCheck, IconX, IconGasStation } from "@tabler/icons-react";
import LoginForm from "../components/LoginForm";
import { useAuth } from "@/hooks/useAuth";
import { paths } from "@/routes/paths";
import { clearServerIp } from "@/lib/storage/serverConfig";
import gasBg from "/Gas-dispensers.jpg";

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
    } catch (error) {
      // If the server is unreachable (network error, not a 401/403), the stored
      // IP may be stale — clear it so the user is prompted to re-enter it.
      const isNetworkError =
        error instanceof TypeError ||
        (error instanceof Error && error.message.toLowerCase().includes('network'));
      if (isNetworkError) {
        clearServerIp();
      }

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
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: 24,
        position: "relative",
        overflow: "hidden",
      }}
    >
      {/* Full-page background image */}
      <Box
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: `url('${gasBg}')`,
          backgroundSize: "cover",
          backgroundPosition: "center",
          filter: "blur(4px) brightness(0.55) saturate(1.1)",
          transform: "scale(1.05)",
        }}
      />
      <Box
        style={{
          position: "absolute",
          inset: 0,
          background:
            "linear-gradient(130deg, rgba(255,255,255,0.48) 0%, rgba(255,247,237,0.42) 40%, rgba(255,255,255,0.38) 100%)",
        }}
      />
      <Paper
        radius="xl"
        shadow="xl"
        style={{
          width: "min(980px, 95vw)",
          overflow: "hidden",
          border: "1px solid rgba(255,255,255,0.45)",
          background: "rgba(255, 255, 255, 0.92)",
          position: "relative",
        }}
      >
        <Box
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            minHeight: 540,
          }}
        >
          {/* Left — glossy transparent login form */}
          <Box
            style={{
              padding: "40px 36px",
              background:
                "linear-gradient(160deg, rgba(255,255,255,0.86) 0%, rgba(255,250,245,0.8) 100%)",
              borderRight: "1px solid rgba(255, 255, 255, 0.6)",
              color: "#1f2937",
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
            }}
          >
            <LoginForm onSubmit={handleLogin} loading={loading} />
            <Button
              component={Link}
              to={paths.demo}
              variant="subtle"
              color="gray"
              mt="sm"
            >
              Explore local demo
            </Button>
          </Box>

          {/* Right — brand panel with gas station photo */}
          <Box
            visibleFrom="sm"
            style={{
              position: "relative",
              overflow: "hidden",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              textAlign: "center",
            }}
          >
            {/* Background image */}
            <Box
              style={{
                position: "absolute",
                inset: 0,
                backgroundImage: `url('${gasBg}')`,
                backgroundSize: "cover",
                backgroundPosition: "center",
                filter: "saturate(1.15)",
              }}
            />

            {/* Warm fuel-toned overlay for readability */}
            <Box
              style={{
                position: "absolute",
                inset: 0,
                background:
                  "linear-gradient(180deg, rgba(255,255,255,0.18) 0%, rgba(194,65,12,0.36) 100%)",
              }}
            />

            {/* Fuel icon */}
            <Box
              style={{
                width: 88,
                height: 88,
                borderRadius: 20,
                background: "rgba(255, 247, 237, 0.38)",
                border: "1px solid rgba(255, 255, 255, 0.38)",
                backdropFilter: "blur(12px)",
                display: "grid",
                placeItems: "center",
                marginBottom: 28,
                position: "relative",
              }}
            >
              <IconGasStation size={44} stroke={1.3} color="#f97316" />
            </Box>

            {/* Brand text */}
            <Text
              fw={800}
              size="xl"
              c="white"
              lh={1.3}
              style={{ letterSpacing: -0.3, position: "relative", textShadow: "0 2px 8px rgba(0,0,0,0.35)" }}
            >
              Maestro Lite
            </Text>
            <Text
              fw={600}
              size="md"
              c="rgba(255,255,255,0.85)"
              mt={4}
              style={{ position: "relative", textShadow: "0 1px 4px rgba(0,0,0,0.35)" }}
            >
              Fuel System
            </Text>

            <Box
              mt={32}
              px="lg"
              py={8}
              style={{
                background: "rgba(255,255,255,0.22)",
                backdropFilter: "blur(8px)",
                borderRadius: 8,
                border: "1px solid rgba(255,255,255,0.3)",
                position: "relative",
              }}
            >
              <Text size="xs" c="rgba(255,255,255,0.7)">
                Backoffice v1.0
              </Text>
            </Box>

            {/* Footer */}
            <Box
              style={{
                position: "absolute",
                left: 36,
                right: 36,
                bottom: 24,
              }}
            >
              <Text size="xs" c="rgba(255,255,255,0.65)" ta="center" style={{ textShadow: "0 1px 3px rgba(0,0,0,0.35)" }}>
                © {new Date().getFullYear()} Maestro Systems
              </Text>
            </Box>
          </Box>
        </Box>
      </Paper>
    </Box>
  );
}
