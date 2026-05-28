import { useTranslation } from 'react-i18next';
import { Stack, Text, Group, UnstyledButton, Box, ThemeIcon } from '@mantine/core';
import { IconCheck } from '@tabler/icons-react';
import { LANGUAGE_OPTIONS, type SupportedLanguage } from '@/lib/i18n';

export function LanguagePanel() {
  const { t, i18n } = useTranslation();
  const currentLang = i18n.language?.slice(0, 2) as SupportedLanguage;

  const handleSelect = (lang: SupportedLanguage) => {
    i18n.changeLanguage(lang);
  };

  return (
    <Stack gap="sm">
      <Text size="sm" c="dimmed">
        {t('settings.languageDesc')}
      </Text>
      <Stack gap={6} mt="xs">
        {LANGUAGE_OPTIONS.map((option) => {
          const isActive = currentLang === option.value;
          return (
            <UnstyledButton
              key={option.value}
              onClick={() => handleSelect(option.value)}
              style={{
                width: '100%',
                padding: '12px 16px',
                borderRadius: 8,
                background: isActive ? 'var(--brand-green-light)' : 'transparent',
                border: isActive ? '1px solid rgba(34, 197, 94, 0.3)' : '1px solid var(--grey-200)',
                transition: 'all 150ms ease',
                cursor: 'pointer',
              }}
            >
              <Group justify="space-between" wrap="nowrap">
                <Group gap="md" wrap="nowrap">
                  <Box
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 8,
                      background: isActive ? 'rgba(34, 197, 94, 0.15)' : 'var(--grey-100)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 18,
                    }}
                  >
                    {option.value === 'en' && '🇬🇧'}
                    {option.value === 'fr' && '🇫🇷'}
                    {option.value === 'pt' && '🇧🇷'}
                    {option.value === 'es' && '🇪🇸'}
                    {option.value === 'sw' && '🇰🇪'}
                  </Box>
                  <Box>
                    <Text size="sm" fw={isActive ? 600 : 400} c={isActive ? 'var(--brand-green)' : 'var(--grey-700)'}>
                      {option.nativeLabel}
                    </Text>
                    <Text size="xs" c="dimmed">
                      {option.label}
                    </Text>
                  </Box>
                </Group>
                {isActive && (
                  <ThemeIcon size={24} radius="xl" color="green" variant="light">
                    <IconCheck size={14} />
                  </ThemeIcon>
                )}
              </Group>
            </UnstyledButton>
          );
        })}
      </Stack>
    </Stack>
  );
}
