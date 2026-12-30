import { uiText, useUiLanguage } from '@/lib/i18n';
import { DatePickerInput } from '@mantine/dates';
import { Group } from '@mantine/core';
import type { DateRange } from '@/types/common';

interface DateRangePickerProps {
  value: DateRange;
  onChange: (value: DateRange) => void;
  label?: string;
}

export function DateRangePicker({ value, onChange, label }: DateRangePickerProps) {
  useUiLanguage();
  return (
    <Group gap="xs">
      <DatePickerInput
        label={label ? `${label} From` : uiText('ui.From')}
        placeholder={uiText('ui.Start_date')}
        value={value.start}
        onChange={(date) => onChange({ ...value, start: date ? new Date(date) : null })}
        maxDate={value.end ?? undefined}
        clearable
      />
      <DatePickerInput
        label={label ? `${label} To` : uiText('ui.To')}
        placeholder={uiText('ui.End_date')}
        value={value.end}
        onChange={(date) => onChange({ ...value, end: date ? new Date(date) : null })}
        minDate={value.start ?? undefined}
        clearable
      />
    </Group>
  );
}
