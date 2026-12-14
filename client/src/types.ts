export type TxType = 'income' | 'expense'

export interface User {
  id: string
  username: string
  createdAt: string
}

export interface Transaction {
  id: string
  type: TxType
  amount: number
  category: string
  note: string
  date: string
  createdAt: string
}

export interface Budget {
  id: string
  month: string
  limit: number
}

export interface Summary {
  income: number
  expense: number
  balance: number
  count: number
  categoryBreakdown: { name: string; value: number }[]
}

export const CATEGORIES = [
  '餐饮',
  '交通',
  '购物',
  '娱乐',
  '居住',
  '医疗',
  '教育',
  '其他',
] as const
