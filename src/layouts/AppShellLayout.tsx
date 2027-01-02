import { useUiLanguage } from '@/lib/i18n';
import { useAccess } from '@/features/access/useAccess';
import { usePumpLog } from '@/features/reports/usePumpLog';
import { useState } from "react";
import { Box } from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import { paths } from "@/routes/paths";
import "@/features/pumps/screens/forecourt.css";
import { Outlet, useMatch } from "react-router-dom";
import SideNav from "./SideNav";
import BackofficeHeader from "./HeaderBar";

function PumpLog(){usePumpLog();return null;}
export default function AppShellLayout() {
  const rtl=useUiLanguage()==='ar';
  const {can}=useAccess();
  const isMobile = useMediaQuery("(max-width: 768px)");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const dashboard = !!useMatch(paths.dashboard);
  const tanks = !!useMatch(paths.monitoringTanks);
  const shifts = !!useMatch(paths.stationShifts + "/*");
  const questions = !!useMatch(paths.smartQuestions);
  const reports = !!useMatch(paths.reports + "/*");
  const nozzles = !!useMatch(paths.nozzleMonitoring);
  const access = !!useMatch('/settings/:section');
  const overlay = isMobile;
  const sidebarVisible = overlay ? mobileOpen : !collapsed;
  const width = overlay ? "min(296px, 86vw)" : "clamp(220px, 17.7vw, 296px)";
  const shellClass = ["fc-shell",access && "access-shell", nozzles && "nozzle-shell", questions && "questions-shell", shifts && "shift-shell", dashboard && "pos-shell", reports && "reports-shell", tanks && "tank-shell"].filter(Boolean).join(" ");

  const handleToggle = () => {
    if (overlay) {
      setMobileOpen((o) => !o);
    } else {
      setCollapsed((c) => !c);
    }
  };

  return (
    <Box className={shellClass} style={{ minHeight: "100vh", background: dashboard ? "#fff" : "var(--content-bg)" }}>
      {/* Mobile overlay backdrop */}
      {overlay && sidebarVisible && (
        <Box className="sidebar-overlay" onClick={handleToggle} />
      )}

      {/* Sidebar */}
      <Box
        className="no-print"
        inert={!sidebarVisible}
        style={{
          position: "fixed",
          top: 0,
          insetInlineStart: 0,
          bottom: "var(--demo-bar, 0px)",
          width,
          zIndex: 100,
          transform: sidebarVisible ? "translateX(0)" : rtl ? "translateX(100%)" : "translateX(-100%)",
          transition: "transform 250ms ease",
        }}
      >
        <Box
          style={{
            height: "100%",
            overflow: "hidden",
            borderInlineEnd: "1px solid var(--sidebar-border)",
          }}
        >
          <div style={{height:"100%"}} onClick={event => { if (overlay && (event.target as Element).closest("a")) setMobileOpen(false) }}><SideNav /></div>
        </Box>
      </Box>

      {/* Main content area */}
      <Box
        className="main-content maestro-workspace"
        style={{
          marginInlineStart: !overlay && sidebarVisible ? width : 0,
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          transition: "margin-inline-start 250ms ease",
        }}
      >
        <BackofficeHeader onToggleNavbar={handleToggle} />

        {/* Main content */}
        <Box
          component="main"
          style={{
            flex: 1,
            // One page padding for every screen so content never sits against the sidebar, header or right edge.
            padding: "var(--page-pad)",
            minWidth: 0,
          }}
        >
          {can('pumps.view')&&<PumpLog/>}<Outlet />
        </Box>
      </Box>
    </Box>
  );
}
