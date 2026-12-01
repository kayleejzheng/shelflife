// Translate only known system wording. Jar names and user-written text stay untouched.
export function jarMessage(message: string) {
  return message.replace('No circle with that code', 'No jar with that code').replace('You are already in this circle', 'You are already in this jar');
}
