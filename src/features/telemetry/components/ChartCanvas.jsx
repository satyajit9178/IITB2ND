import { useCallback, useEffect, useRef } from 'react';
import Chart from 'chart.js/auto';

function buildChartOptions(options, onElementClick) {
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: {
      duration: 700,
      easing: 'easeOutQuart',
    },
    interaction: {
      intersect: false,
      mode: 'nearest',
    },
    plugins: {
      legend: {
        labels: {
          boxWidth: 10,
          color: '#3f3f46',
          font: { weight: '700' },
        },
      },
      tooltip: {
        backgroundColor: '#18181b',
        titleFont: { weight: '800' },
        bodyFont: { weight: '600' },
        padding: 10,
      },
      ...(options?.plugins ?? {}),
    },
    scales: options?.scales,
    indexAxis: options?.indexAxis,
    parsing: options?.parsing,
    onClick: (event, elements, chart) => {
      if (elements.length) {
        onElementClick?.(elements[0], chart);
      }
      options?.onClick?.(event, elements, chart);
    },
  };
}

export function ChartCanvas({ type, data, options, onElementClick }) {
  const canvasRef = useRef(null);
  const chartRef = useRef(null);
  const chartTypeRef = useRef(null);
  const onElementClickRef = useRef(onElementClick);
  onElementClickRef.current = onElementClick;

  // Stable click handler that reads from ref — avoids chart recreation on callback identity change
  const stableClickHandler = useCallback((element, chart) => {
    onElementClickRef.current?.(element, chart);
  }, []);

  useEffect(() => {
    if (!canvasRef.current) return undefined;

    const mergedOptions = buildChartOptions(options, stableClickHandler);

    // If chart exists and type hasn't changed, update in-place
    if (chartRef.current && chartTypeRef.current === type) {
      chartRef.current.data = data;
      chartRef.current.options = mergedOptions;
      chartRef.current.update('none');
      return undefined;
    }

    // Type changed or first mount — destroy and recreate
    chartRef.current?.destroy();
    chartTypeRef.current = type;

    chartRef.current = new Chart(canvasRef.current, {
      type,
      data,
      options: mergedOptions,
    });

    return () => {
      chartRef.current?.destroy();
      chartRef.current = null;
      chartTypeRef.current = null;
    };
  }, [type, data, options, stableClickHandler]);

  return <canvas ref={canvasRef} />;
}