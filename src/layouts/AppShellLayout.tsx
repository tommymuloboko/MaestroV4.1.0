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

const SIDEBAR_WIDTH = 240;
const SIDEBAR_MARGIN = 10;

function PumpLog(){usePumpLog();return null;}
export default function AppShellLayout() {
  const {can}=useAccess();
  const isMobile = useMediaQuery("(max-width: 768px)");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const dashboard = !!useMatch(paths.dashboard);
  const tanks = !!useMatch(paths.monitoringTanks);
  const pumps = !!useMatch(paths.monitoringPumps);
  const reports = !!useMatch(paths.reports + "/*");
  const forecourt = pumps || tanks || reports;
  const overlay = isMobile;
  const sidebarVisible = isMobile ? mobileOpen : !collapsed;
  const width = reports ? 260 : dashboard ? 220 : pumps ? 240 : forecourt ? 232 : SIDEBAR_WIDTH;
  const margin = dashboard || forecourt || isMobile ? 0 : SIDEBAR_MARGIN;

  const handleToggle = () => {
    if (isMobile) {
      setMobileOpen((o) => !o);
    } else {
      setCollapsed((c) => !c);
    }
  };

  return (
    <Box className={dashboard ? "pos-shell" : reports ? "fc-shell reports-shell" : tanks ? "fc-shell tank-shell" : forecourt ? "fc-shell" : undefined} style={{ minHeight: "100vh", background: dashboard ? "#fff" : "var(--content-bg)" }}>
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
            borderRadius: dashboard || forecourt ? 0 : 12,
            overflow: "hidden",
            border: "1px solid var(--sidebar-border)",
            boxShadow: dashboard || forecourt ? "none" : "0 4px 12px rgba(0, 0, 0, 0.08)",
          }}
        >
          <div style={{height:"100%"}} onClick={event => { if (isMobile && (event.target as Element).closest("a")) setMobileOpen(false) }}><SideNav /></div>
        </Box>
      </Box>

      {/* Main content area */}
      <Box
        className="main-content"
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
            height: dashboard ? 84 : pumps ? 56 : 64,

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
          <BackofficeHeader showClock={pumps || tanks || reports} forecourt={forecourt} dashboard={dashboard} onToggleNavbar={handleToggle} />
        </Box>

        {/* Main content */}
        <Box
          component="main"
          style={{
            flex: 1,
            padding: forecourt ? 0 : dashboard ? "clamp(12px,1.4vw,26px)" : isMobile ? "14px 12px 24px" : "14px 20px 24px",
          }}
        >
          {can('pumps.view')&&<PumpLog/>}<Outlet />
        </Box>
      </Box>
    </Box>
  );
}
