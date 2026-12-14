import client from './client'
import type { Transaction, TxType } from '../types'

export interface TxPayload {
  type: TxType
  amount: number
  category: string
  note?: string
  date: string
}

export interface TxQuery {
  month?: string
  type?: TxType
  category?: string
  keyword?: string
}

export async function listTransactions(params: TxQuery = {}) {
  const { data } = await client.get<Transaction[]>('/transactions', { params })
  return data
}

export async function createTransaction(payload: TxPayload) {
  const { data } = await client.post<Transaction>('/transactions', payload)
  return data
}

export async function updateTransaction(id: string, payload: TxPayload) {
  const { data } = await client.put<Transaction>(`/transactions/${id}`, payload)
  return data
}

export async function deleteTransaction(id: string) {
  await client.delete(`/transactions/${id}`)
}
