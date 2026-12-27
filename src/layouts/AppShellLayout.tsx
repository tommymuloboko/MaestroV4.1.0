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

const SIDEBAR_WIDTH = 250;

function PumpLog(){usePumpLog();return null;}
export default function AppShellLayout() {
  const {can}=useAccess();
  const isMobile = useMediaQuery("(max-width: 768px)");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const dashboard = !!useMatch(paths.dashboard);
  const tanks = !!useMatch(paths.monitoringTanks);
  const shifts = !!useMatch(paths.stationShifts + "/*");
  const questions = !!useMatch(paths.smartQuestions);
  const reports = !!useMatch(paths.reports + "/*");
  const overlay = isMobile;
  const sidebarVisible = isMobile ? mobileOpen : !collapsed;
  // Same sidebar width, position and style on every page so it doesn't jump.
  const width = SIDEBAR_WIDTH;
  const margin = 0;
  const shellClass = ["fc-shell", questions && "questions-shell", shifts && "shift-shell", dashboard && "pos-shell", reports && "reports-shell", tanks && "tank-shell"].filter(Boolean).join(" ");

  const handleToggle = () => {
    if (isMobile) {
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
        style={{
          position: "fixed",
          top: margin,
          left: margin,
          bottom: margin,
          width,
          zIndex: 100,
          transform: sidebarVisible ? "translateX(0)" : `translateX(-${width + margin * 2}px)`,
          transition: "transform 250ms ease",
        }}
      >
        <Box
          style={{
            height: "100%",
            overflow: "hidden",
            border: "1px solid var(--sidebar-border)",
          }}
        >
          <div style={{height:"100%"}} onClick={event => { if (isMobile && (event.target as Element).closest("a")) setMobileOpen(false) }}><SideNav /></div>
        </Box>
      </Box>

      {/* Main content area */}
      <Box
        className="main-content maestro-workspace"
        style={{
          marginLeft: !overlay && sidebarVisible ? width + margin * 2 : 0,
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          transition: "margin-left 250ms ease",
        }}
      >
        {/* Header */}
        <Box
          component="header"
          className="no-print"
          style={{
            height: dashboard ? 84 : 64,

            flexShrink: 0,
            background: "#ffffff",
            borderBottom: "1px solid #e8ebf2",
            display: "flex",
            alignItems: "center",
            padding: "0 20px",
            position: "sticky",
            top: 0,
            zIndex: 50,
          }}
        >
          {/* Same header on every page: station name, clock and one status pill. */}
          <BackofficeHeader showClock={!dashboard} forecourt={!dashboard} dashboard={dashboard} onToggleNavbar={handleToggle} />
        </Box>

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
