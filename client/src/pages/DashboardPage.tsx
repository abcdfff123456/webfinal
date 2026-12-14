import { useMemo, useState } from 'react'
import { Card, Col, Row, Statistic, DatePicker, Empty } from 'antd'
import {
  ArrowUpOutlined,
  ArrowDownOutlined,
  WalletOutlined,
} from '@ant-design/icons'
import { useQuery } from '@tanstack/react-query'
import dayjs, { Dayjs } from 'dayjs'
import { fetchSummary } from '../api/stats'
import EChart from '../components/EChart'
import type { EChartsOption } from 'echarts'

export default function DashboardPage() {
  const [month, setMonth] = useState(dayjs().format('YYYY-MM'))
  const { data, isLoading } = useQuery({
    queryKey: ['summary', month],
    queryFn: () => fetchSummary(month),
  })

  const pieOption = useMemo<EChartsOption>(() => {
    const items = data?.categoryBreakdown ?? []
    return {
      tooltip: { trigger: 'item' },
      legend: { bottom: 0, type: 'scroll' },
      series: [
        {
          type: 'pie',
          radius: ['40%', '68%'],
          center: ['50%', '44%'],
          data: items,
          label: { formatter: '{b}: {d}%' },
        },
      ],
    }
  }, [data])

  const trendOption = useMemo<EChartsOption>(() => {
    return {
      tooltip: { trigger: 'axis' },
      grid: { left: 48, right: 24, top: 32, bottom: 32 },
      xAxis: { type: 'category', data: ['收入', '支出', '结余'] },
      yAxis: { type: 'value' },
      series: [
        {
          type: 'bar',
          data: [
            data?.income ?? 0,
            data?.expense ?? 0,
            data?.balance ?? 0,
          ],
          itemStyle: {
            color: (p: any) =>
              ['#0ab861', '#e8463a', '#0f6bff'][p.dataIndex],
          },
          label: { show: true, position: 'top' },
        },
      ],
    }
  }, [data])

  return (
    <>
      <DatePicker
        picker="month"
        value={dayjs(month)}
        onChange={(d: Dayjs | null) => setMonth(d ? d.format('YYYY-MM') : '')}
        allowClear={false}
        style={{ marginBottom: 16 }}
      />

      <Row gutter={16}>
        <Col xs={24} sm={8}>
          <Card>
            <Statistic
              title="本月收入"
              value={data?.income ?? 0}
              precision={2}
              prefix={<ArrowUpOutlined />}
              valueStyle={{ color: '#0ab861' }}
              loading={isLoading}
            />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card>
            <Statistic
              title="本月支出"
              value={data?.expense ?? 0}
              precision={2}
              prefix={<ArrowDownOutlined />}
              valueStyle={{ color: '#e8463a' }}
              loading={isLoading}
            />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card>
            <Statistic
              title="本月结余"
              value={data?.balance ?? 0}
              precision={2}
              prefix={<WalletOutlined />}
              valueStyle={{ color: '#0f6bff' }}
              loading={isLoading}
            />
          </Card>
        </Col>
      </Row>

      <Row gutter={16} style={{ marginTop: 16 }}>
        <Col xs={24} lg={14}>
          <Card title="收支概览">
            <EChart option={trendOption} height={300} />
          </Card>
        </Col>
        <Col xs={24} lg={10}>
          <Card title="支出分类占比">
            {data?.categoryBreakdown?.length ? (
              <EChart option={pieOption} height={300} />
            ) : (
              <Empty description="暂无支出数据" style={{ padding: '60px 0' }} />
            )}
          </Card>
        </Col>
      </Row>
    </>
  )
}
