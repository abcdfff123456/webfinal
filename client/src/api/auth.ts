import client from './client'
import type { User } from '../types'

export interface AuthResult {
  token: string
  user: User
}

export async function register(username: string, password: string) {
  const { data } = await client.post<AuthResult>('/auth/register', {
    username,
    password,
  })
  return data
}

export async function login(username: string, password: string) {
  const { data } = await client.post<AuthResult>('/auth/login', {
    username,
    password,
  })
  return data
}

export async function fetchMe() {
  const { data } = await client.get<User>('/auth/me')
  return data
}
