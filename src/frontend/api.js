import { invoke } from '@forge/bridge';

export async function call(name, payload) {
  const response = await invoke(name, payload);
  if (!response?.ok) throw new Error(response?.message ?? 'Something went wrong. Please try again.');
  return response.data;
}
