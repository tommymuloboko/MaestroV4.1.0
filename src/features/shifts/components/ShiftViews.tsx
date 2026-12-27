import { NavLink } from 'react-router-dom';
import { IconLayoutDashboard, IconIdBadge2 } from '@tabler/icons-react';
import { paths } from '@/routes/paths';
import './shift-views.css';

export function ShiftViews() {
  return <nav className="shift-views no-print" aria-label="Station shifts">
    <NavLink end to={paths.stationShifts}><IconLayoutDashboard/>Overview</NavLink>
    <NavLink to={paths.advancedShifts}><IconIdBadge2/>Manage Shifts</NavLink>
  </nav>;
}
