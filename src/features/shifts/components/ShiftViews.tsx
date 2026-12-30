import { uiText, useUiLanguage } from '@/lib/i18n';
import { NavLink } from 'react-router-dom';
import { IconLayoutDashboard, IconIdBadge2 } from '@tabler/icons-react';
import { paths } from '@/routes/paths';
import './shift-views.css';

export function ShiftViews() {
  useUiLanguage();
  return <nav className="shift-views no-print" aria-label={uiText('ui.Station_shifts')}>
    <NavLink end to={paths.stationShifts}><IconLayoutDashboard/>{uiText('monitoring.overview')}</NavLink>
    <NavLink to={paths.advancedShifts}><IconIdBadge2/>{uiText('nav.manageShifts')}</NavLink>
  </nav>;
}
