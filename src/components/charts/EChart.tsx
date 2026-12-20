import { useEffect, useRef } from 'react';
import * as echarts from 'echarts';
import type { EChartsOption } from 'echarts';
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
