import { useEffect, useRef } from 'react';
import * as echarts from 'echarts/core';
import { BarChart, LineChart, PieChart, ScatterChart } from 'echarts/charts';
import {
  GraphicComponent,
  GridComponent,
  LegendComponent,
  LegendScrollComponent,
  MarkLineComponent,
  MarkPointComponent,
  TitleComponent,
  TooltipComponent,
} from 'echarts/components';
import { LabelLayout } from 'echarts/features';
import { CanvasRenderer } from 'echarts/renderers';
import type { EChartsOption } from 'echarts';

// Register only what the app's charts use, instead of the full echarts bundle.
// Add the matching chart/component here when a new series type is introduced.
echarts.use([
  BarChart, LineChart, PieChart, ScatterChart,
  GraphicComponent, GridComponent, LegendComponent, LegendScrollComponent,
  MarkLineComponent, MarkPointComponent, TitleComponent, TooltipComponent,
  LabelLayout, CanvasRenderer,
]);
import { useMantineColorScheme } from '@mantine/core';

interface EChartProps {
  option: EChartsOption;
  height?: number | string;
  loading?: boolean;
  notMerge?: boolean;
}

export function EChart({ option, height = 300, loading, notMerge = false }: EChartProps) {
  const chartRef = useRef<HTMLDivElement>(null);
  const chartInstance = useRef<echarts.ECharts | null>(null);
  const { colorScheme } = useMantineColorScheme();

  useEffect(() => {
    if (!chartRef.current) return;

    chartInstance.current = echarts.init(chartRef.current, colorScheme);

    let frame = 0;
    const handleResize = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => chartInstance.current?.resize());
    };

    const observer = new ResizeObserver(handleResize);
    observer.observe(chartRef.current);

    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      chartInstance.current?.dispose();
    };
  }, [colorScheme]);

  useEffect(() => {
    if (chartInstance.current) {
      if (loading) {
        chartInstance.current.showLoading();
      } else {
        chartInstance.current.hideLoading();
        chartInstance.current.setOption(option, { notMerge });
      }
    }
  }, [option, loading, notMerge]);

  return <div ref={chartRef} style={{ width: '100%', height }} />;
}
