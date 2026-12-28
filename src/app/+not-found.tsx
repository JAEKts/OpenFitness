import { Redirect } from 'expo-router';

/** A link to a page that doesn't exist opens Today instead of an error. */
export default function NotFound() {
  return <Redirect href="/" />;
}
