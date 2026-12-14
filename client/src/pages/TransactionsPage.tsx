import { useMemo, useState } from 'react'
import {
  Button,
  Card,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  message,
  DatePicker,
} from 'antd'
import { PlusOutlined, SearchOutlined } from '@ant-design/icons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import dayjs, { Dayjs } from 'dayjs'
import {
  listTransactions,
  createTransaction,
  updateTransaction,
  deleteTransaction,
  type TxPayload,
} from '../api/transactions'
import { CATEGORIES, type Transaction } from '../types'

export default function TransactionsPage() {
  const queryClient = useQueryClient()
  const [month, setMonth] = useState<string>(dayjs().format('YYYY-MM'))
  const [type, setType] = useState<'income' | 'expense' | undefined>()
  const [keyword, setKeyword] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Transaction | null>(null)
  const [form] = Form.useForm()

  const { data = [], isLoading } = useQuery({
    queryKey: ['transactions', month, type, keyword],
    queryFn: () => listTransactions({ month, type, keyword }),
  })

  const createMutation = useMutation({
    mutationFn: (p: TxPayload) => createTransaction(p),
    onSuccess: () => {
      message.success('已添加')
      setModalOpen(false)
      queryClient.invalidateQueries({ queryKey: ['transactions'] })
      queryClient.invalidateQueries({ queryKey: ['summary'] })
    },
    onError: (e: any) => message.error(e.response?.data?.message || '添加失败'),
  })

  const updateMutation = useMutation({
    mutationFn: (p: TxPayload & { id: string }) =>
      updateTransaction(p.id, p),
    onSuccess: () => {
      message.success('已更新')
      setModalOpen(false)
      queryClient.invalidateQueries({ queryKey: ['transactions'] })
      queryClient.invalidateQueries({ queryKey: ['summary'] })
    },
    onError: (e: any) => message.error(e.response?.data?.message || '更新失败'),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteTransaction(id),
    onSuccess: () => {
      message.success('已删除')
      queryClient.invalidateQueries({ queryKey: ['transactions'] })
      queryClient.invalidateQueries({ queryKey: ['summary'] })
    },
    onError: () => message.error('删除失败'),
  })

  const openCreate = () => {
    setEditing(null)
    form.resetFields()
    form.setFieldsValue({ type: 'expense', date: dayjs() })
    setModalOpen(true)
  }

  const openEdit = (tx: Transaction) => {
    setEditing(tx)
    form.setFieldsValue({
      type: tx.type,
      amount: tx.amount,
      category: tx.category,
      note: tx.note,
      date: dayjs(tx.date),
    })
    setModalOpen(true)
  }

  const handleSubmit = () => {
    form.validateFields().then((values) => {
      const payload: TxPayload = {
        type: values.type,
        amount: values.amount,
        category: values.category,
        note: values.note,
        date: values.date.format('YYYY-MM-DD'),
      }
      if (editing) updateMutation.mutate({ ...payload, id: editing.id })
      else createMutation.mutate(payload)
    })
  }

  const columns = useMemo(
    () => [
      {
        title: '日期',
        dataIndex: 'date',
        key: 'date',
        sorter: (a: Transaction, b: Transaction) => a.date.localeCompare(b.date),
      },
      {
        title: '类型',
        dataIndex: 'type',
        key: 'type',
        render: (t: string) =>
          t === 'income' ? (
            <Tag color="green">收入</Tag>
          ) : (
            <Tag color="red">支出</Tag>
          ),
      },
      { title: '分类', dataIndex: 'category', key: 'category' },
      {
        title: '金额',
        dataIndex: 'amount',
        key: 'amount',
        render: (v: number, r: Transaction) => (
          <span style={{ color: r.type === 'expense' ? '#e8463a' : '#0ab861' }}>
            {r.type === 'expense' ? '-' : '+'}¥{v.toFixed(2)}
          </span>
        ),
      },
      { title: '备注', dataIndex: 'note', key: 'note', ellipsis: true },
      {
        title: '操作',
        key: 'action',
        render: (_: unknown, r: Transaction) => (
          <Space>
            <Button type="link" size="small" onClick={() => openEdit(r)}>
              编辑
            </Button>
            <Popconfirm
              title="确定删除这条账单？"
              onConfirm={() => deleteMutation.mutate(r.id)}
            >
              <Button type="link" size="small" danger>
                删除
              </Button>
            </Popconfirm>
          </Space>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  )

  return (
    <Card
      title="账单明细"
      extra={
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
          记一笔
        </Button>
      }
    >
      <Space style={{ marginBottom: 16 }} wrap>
        <DatePicker
          picker="month"
          value={dayjs(month)}
          onChange={(d: Dayjs | null) => setMonth(d ? d.format('YYYY-MM') : '')}
          allowClear={false}
        />
        <Select
          value={type}
          onChange={setType}
          placeholder="收支类型"
          allowClear
          style={{ width: 120 }}
          options={[
            { value: 'income', label: '收入' },
            { value: 'expense', label: '支出' },
          ]}
        />
        <Input
          prefix={<SearchOutlined />}
          placeholder="搜索备注/分类"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          allowClear
          style={{ width: 200 }}
        />
      </Space>

      <Table
        rowKey="id"
        columns={columns}
        dataSource={data}
        loading={isLoading}
        pagination={{ pageSize: 10, showTotal: (t) => `共 ${t} 条` }}
      />

      <Modal
        title={editing ? '编辑账单' : '记一笔'}
        open={modalOpen}
        onOk={handleSubmit}
        onCancel={() => setModalOpen(false)}
        confirmLoading={createMutation.isPending || updateMutation.isPending}
        okText="保存"
        cancelText="取消"
        destroyOnClose
      >
        <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item name="type" label="收支类型" rules={[{ required: true }]}>
            <Select
              options={[
                { value: 'expense', label: '支出' },
                { value: 'income', label: '收入' },
              ]}
            />
          </Form.Item>
          <Form.Item
            name="amount"
            label="金额"
            rules={[{ required: true, message: '请输入金额' }]}
          >
            <InputNumber min={0.01} precision={2} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item
            name="category"
            label="分类"
            rules={[{ required: true, message: '请选择分类' }]}
          >
            <Select options={CATEGORIES.map((c) => ({ value: c, label: c }))} />
          </Form.Item>
          <Form.Item name="date" label="日期" rules={[{ required: true }]}>
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="note" label="备注">
            <Input.TextArea rows={2} maxLength={200} showCount />
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  )
}
