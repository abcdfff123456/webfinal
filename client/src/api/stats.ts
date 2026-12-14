import client from './client'
import type { Budget, Summary } from '../types'

export async function fetchSummary(month?: string) {
  const { data } = await client.get<Summary>('/stats/summary', {
    params: { month },
  })
  return data
}

export async function fetchBudgets(month?: string) {
  const { data } = await client.get<Budget[]>('/budgets', { params: { month } })
  return data
}

export async function saveBudget(month: string, limit: number) {
  const { data } = await client.put<Budget>(`/budgets/${month}`, { limit })
  return data
}
