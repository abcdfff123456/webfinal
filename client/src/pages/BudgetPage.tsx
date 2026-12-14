import { useState } from 'react'
import {
  Button,
  Card,
  DatePicker,
  Form,
  InputNumber,
  Progress,
  Space,
  Statistic,
  message,
  Modal,
} from 'antd'
import { SettingOutlined } from '@ant-design/icons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import dayjs, { Dayjs } from 'dayjs'
import { fetchBudgets, fetchSummary, saveBudget } from '../api/stats'

export default function BudgetPage() {
  const queryClient = useQueryClient()
  const [month, setMonth] = useState(dayjs().format('YYYY-MM'))
  const [open, setOpen] = useState(false)
  const [form] = Form.useForm()

  const { data: budgets } = useQuery({
    queryKey: ['budgets', month],
    queryFn: () => fetchBudgets(month),
  })

  const { data: summary } = useQuery({
    queryKey: ['summary', month],
    queryFn: () => fetchSummary(month),
  })

  const saveMutation = useMutation({
    mutationFn: (limit: number) => saveBudget(month, limit),
    onSuccess: () => {
      message.success('预算已保存')
      setOpen(false)
      queryClient.invalidateQueries({ queryKey: ['budgets'] })
    },
    onError: (e: any) => message.error(e.response?.data?.message || '保存失败'),
  })

  const budget = budgets?.[0]
  const limit = budget?.limit ?? 0
  const spent = summary?.expense ?? 0
  const percent = limit > 0 ? Math.min(100, Math.round((spent / limit) * 100)) : 0
  const over = limit > 0 && spent > limit

  const openModal = () => {
    form.setFieldsValue({ limit: budget?.limit ?? 0 })
    setOpen(true)
  }

  return (
    <Card
      title="预算管理"
      extra={
        <Button icon={<SettingOutlined />} onClick={openModal}>
          设置预算
        </Button>
      }
    >
      <DatePicker
        picker="month"
        value={dayjs(month)}
        onChange={(d: Dayjs | null) => setMonth(d ? d.format('YYYY-MM') : '')}
        allowClear={false}
        style={{ marginBottom: 24 }}
      />

      <Space direction="vertical" size="large" style={{ width: '100%' }}>
        <Statistic
          title={`${month} 预算额度`}
          value={limit}
          precision={2}
          prefix="¥"
        />
        <div>
          <Progress
            percent={percent}
            status={over ? 'exception' : 'active'}
            strokeColor={over ? '#e8463a' : '#0FDC78'}
          />
          <div style={{ marginTop: 8, color: over ? '#e8463a' : '#52525b' }}>
            已支出 ¥{spent.toFixed(2)}
            {over
              ? `，超出预算 ¥${(spent - limit).toFixed(2)}`
              : limit > 0
                ? `，剩余 ¥${(limit - spent).toFixed(2)}`
                : '，尚未设置预算'}
          </div>
        </div>
      </Space>

      <Modal
        title="设置月度预算"
        open={open}
        onOk={() =>
          form.validateFields().then((v) => saveMutation.mutate(v.limit))
        }
        onCancel={() => setOpen(false)}
        confirmLoading={saveMutation.isPending}
        okText="保存"
        cancelText="取消"
        destroyOnClose
      >
        <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item
            name="limit"
            label={`${month} 预算额度（元）`}
            rules={[{ required: true, message: '请输入预算金额' }]}
          >
            <InputNumber min={0} precision={2} style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  )
}
