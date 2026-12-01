const normalize = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const aliases: Record<string, string[]> = {
  'i love you': ['i love you', 'love'],
  'hello / open palm': ['hello'],
  'namaste / greeting': ['namaste', 'namaskar'],
}
export function learningTarget(label: string, trainedLabels: string[]): string | undefined {
  const choices = aliases[label.toLowerCase()] || [label, ...label.split('/')]
  return trainedLabels.find(trained => choices.some(choice => normalize(choice) === normalize(trained)))
}
export function learningScore(target: string | undefined, prediction: { label: string; confidence: number } | null): number {
  if (!target || !prediction || normalize(target) !== normalize(prediction.label) || !Number.isFinite(prediction.confidence)) return 0
  return Math.round(Math.max(0, Math.min(1, prediction.confidence)) * 100)
}
