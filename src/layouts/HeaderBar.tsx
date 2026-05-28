import React from "react";
import {
  Group,
  Box,
  Text,
  Badge,
  Avatar,
  ActionIcon,
  Popover,
  UnstyledButton,
  Stack,
  ThemeIcon,
} from "@mantine/core";
import {
  IconBell,
  IconMenu2,
  IconLanguage,
  IconCheck,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { useAuth } from "@/hooks/useAuth";
import { useStationConfig } from "@/hooks/useStationConfig";
import BackendStatusIndicator from "@/components/BackendStatusIndicator";
import { LANGUAGE_OPTIONS, type SupportedLanguage } from "@/lib/i18n";

type BackofficeHeaderProps = {
  bannerText?: React.ReactNode;
  onToggleNavbar?: () => void;
};

function useClock(): string {
  const [now, setNow] = React.useState<Date>(new Date());

  React.useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const time = now.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  const ampm = now
    .toLocaleTimeString([], { hour: "2-digit" })
    .includes("AM")
    ? "AM"
    : "PM";

  return `${time} ${ampm}`;
}

export default function BackofficeHeader({
  bannerText,
  onToggleNavbar,
}: BackofficeHeaderProps) {
  const { user: authUser } = useAuth();
  const { stationName: configStationName } = useStationConfig();
  const { t, i18n } = useTranslation();

  const timeText = useClock();
  const showBanner = Boolean(bannerText);

  const [userPopoverOpened, setUserPopoverOpened] = React.useState<boolean>(false);
  const [langPopoverOpened, setLangPopoverOpened] = React.useState<boolean>(false);

  const currentLang = (i18n.language?.slice(0, 2) || "en") as SupportedLanguage;
  const currentLangOption = LANGUAGE_OPTIONS.find(l => l.value === currentLang) ?? LANGUAGE_OPTIONS[0];

  const displayName = React.useMemo<string>(() => {
    return authUser?.name || authUser?.username || t('header.user', 'User');
  }, [authUser?.name, authUser?.username, t]);

  const roleLabel = React.useMemo<string>(() => {
    const raw = authUser?.role || "";
    const t = String(raw).replace(/_/g, " ").trim();
    if (!t) return "User";
    return t.replace(/\b\w/g, (m: string) => m.toUpperCase());
  }, [authUser?.role]);

  const stationName: string = configStationName || "Station";
  const avatarInitial: string = (displayName || "A").slice(0, 1).toUpperCase();

  return (
    <Group
      h="100%"
      w="100%"
      justify="space-between"
      wrap="nowrap"
      align="center"
    >
      {/* Left side */}
      <Group gap="sm" wrap="nowrap" align="center" style={{ minWidth: 0 }}>
        {onToggleNavbar && (
          <ActionIcon
            variant="subtle"
            radius="md"
            size={36}
            onClick={onToggleNavbar}
            aria-label="Toggle navigation"
            styles={{
              root: {
                border: "1px solid var(--grey-200)",
                background: "var(--grey-50)",
                color: "var(--grey-600)",
                "&:hover": { background: "var(--grey-100)" },
              },
            }}
          >
            <IconMenu2 size={18} />
          </ActionIcon>
        )}

        {/* Station badge */}
        <Badge
          size="lg"
          variant="light"
          radius="md"
          styles={{
            root: {
              height: 36,
              textTransform: "none",
              fontWeight: 600,
              paddingInline: 14,
              display: "flex",
              alignItems: "center",
              flexShrink: 0,
              background: "var(--brand-green-light)",
              color: "#15803d",
              border: "1px solid rgba(34, 197, 94, 0.2)",
            },
          }}
        >
          {stationName}
        </Badge>

        {/* Banner (optional) */}
        {showBanner && (
          <Box
            px="md"
            py={10}
            visibleFrom="sm"
            style={{
              background: "var(--fuel-orange-light)",
              border: "1px solid rgba(249, 115, 22, 0.2)",
              borderRadius: 10,
              minWidth: 0,
            }}
          >
            <Text fw={800} c="var(--fuel-orange-deep)" truncate>
              {bannerText}
            </Text>
          </Box>
        )}
      </Group>

      {/* Right side */}
      <Group gap="sm" wrap="nowrap" align="center">
        {/* Clock */}
        <Badge
          size="lg"
          radius="md"
          visibleFrom="xs"
          styles={{
            root: {
              height: 36,
              fontWeight: 600,
              letterSpacing: 0.3,
              paddingInline: 14,
              display: "flex",
              alignItems: "center",
              background: "var(--grey-50)",
              color: "var(--grey-700)",
              border: "1px solid var(--grey-200)",
            },
          }}
        >
          {timeText}
        </Badge>

        {/* Backend status indicator */}
        <BackendStatusIndicator />

        {/* Language switcher */}
        <Popover
          opened={langPopoverOpened}
          onChange={setLangPopoverOpened}
          position="bottom-end"
          withArrow
          shadow="md"
          width={200}
        >
          <Popover.Target>
            <ActionIcon
              variant="subtle"
              radius="md"
              size={36}
              onClick={() => setLangPopoverOpened((o) => !o)}
              aria-label="Switch language"
              title={currentLangOption.nativeLabel}
              styles={{
                root: {
                  border: "1px solid var(--grey-200)",
                  background: "var(--grey-50)",
                  color: "var(--grey-600)",
                  "&:hover": { background: "var(--grey-100)" },
                },
              }}
            >
              <IconLanguage size={18} />
            </ActionIcon>
          </Popover.Target>

          <Popover.Dropdown p="xs">
            <Text size="xs" fw={600} c="dimmed" px={4} pb={6} tt="uppercase" style={{ letterSpacing: 0.5 }}>
              {t('header.language', 'Language')}
            </Text>
            <Stack gap={2}>
              {LANGUAGE_OPTIONS.map((option) => {
                const isActive = currentLang === option.value;
                return (
                  <UnstyledButton
                    key={option.value}
                    onClick={() => {
                      i18n.changeLanguage(option.value);
                      setLangPopoverOpened(false);
                    }}
                    style={{
                      width: "100%",
                      padding: "7px 10px",
                      borderRadius: 6,
                      background: isActive ? "var(--brand-green-light)" : "transparent",
                      cursor: "pointer",
                    }}
                    className={isActive ? undefined : "nav-item"}
                  >
                    <Group gap="sm" justify="space-between" wrap="nowrap">
                      <Group gap="xs" wrap="nowrap">
                        <Text size="md" lh={1}>
                          {option.value === "en" && "🇬🇧"}
                          {option.value === "fr" && "🇫🇷"}
                          {option.value === "pt" && "🇧🇷"}
                          {option.value === "es" && "🇪🇸"}
                          {option.value === "sw" && "🇰🇪"}
                        </Text>
                        <Text size="sm" fw={isActive ? 600 : 400} c={isActive ? "var(--brand-green)" : "var(--grey-700)"}>
                          {option.nativeLabel}
                        </Text>
                      </Group>
                      {isActive && (
                        <ThemeIcon size={18} radius="xl" color="green" variant="light">
                          <IconCheck size={11} />
                        </ThemeIcon>
                      )}
                    </Group>
                  </UnstyledButton>
                );
              })}
            </Stack>
          </Popover.Dropdown>
        </Popover>

        {/* Notifications */}
        <ActionIcon
          variant="subtle"
          radius="md"
          size={36}
          styles={{
            root: {
              border: "1px solid var(--grey-200)",
              background: "var(--grey-50)",
              color: "var(--grey-600)",
              "&:hover": { background: "var(--grey-100)" },
            },
          }}
        >
          <IconBell size={18} />
        </ActionIcon>

        <Popover
          opened={userPopoverOpened}
          onChange={setUserPopoverOpened}
          position="bottom-end"
          withArrow
          shadow="md"
        >
          <Popover.Target>
            <UnstyledButton
              aria-label="User menu"
              onClick={() => setUserPopoverOpened((o) => !o)}
              style={{
                width: 36,
                height: 36,
                borderRadius: 8,
                display: "grid",
                placeItems: "center",
                border: "1px solid var(--grey-200)",
                background: "var(--grey-50)",
              }}
            >
              <Avatar radius="md" color="brand" size={28}>
                {avatarInitial}
              </Avatar>
            </UnstyledButton>
          </Popover.Target>

          <Popover.Dropdown>
            <Text fw={800} size="sm">
              {displayName}
            </Text>
            <Text c="dimmed" size="xs">
              {roleLabel}
            </Text>
          </Popover.Dropdown>
        </Popover>
      </Group>
    </Group>
  );
}
