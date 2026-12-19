import { invoke, router } from '@forge/bridge';

/** Calls the backend and throws a readable error when it says no. */
export async function call(name, payload) {
  const response = await invoke(name, payload);
  if (!response?.ok) throw new Error(response?.message ?? 'Something went wrong. Please try again.');
  return response.data;
}

export const openPage = (url) => router.open(url);
export const openTicket = (issueKey) => router.open(`/browse/${issueKey}`);
