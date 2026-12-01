// Fresh, isolated NLP time interpretation set. Do not use these utterances or labels to tune prompts.
// It is a focused date/start-time slice, not the complete multilingual promotion benchmark.
const examples = [
  ['2 PM', 'alas-dos ng hapon', '14:00'], ['3 PM', 'alas-tres ng hapon', '15:00'], ['4 PM', 'alas-kuwatro ng hapon', '16:00'],
  ['5 PM', 'alas-singko ng hapon', '17:00'], ['6 PM', 'alas-sais ng hapon', '18:00'], ['7 PM', 'alas-siyete ng gabi', '19:00'],
  ['8 PM', 'alas-otso ng gabi', '20:00'], ['9 AM', 'alas-nuwebe ng umaga', '09:00'], ['10 AM', 'alas-diyes ng umaga', '10:00'],
  ['11 AM', 'alas-onse ng umaga', '11:00'], ['12 noon', 'tanghali', '12:00'], ['1 PM', 'ala-una ng hapon', '13:00'],
  ['2:30 PM', 'alas-dos y medya ng hapon', '14:30'], ['3:15 PM', 'alas-tres kinse ng hapon', '15:15'],
  ['4:45 PM', 'alas-kuwatro kuwarenta y singko ng hapon', '16:45'], ['8:30 AM', 'alas-otso y medya ng umaga', '08:30'],
  ['10:15 AM', 'alas-diyes kinse ng umaga', '10:15'], ['11:45 AM', 'alas-onse kuwarenta y singko ng umaga', '11:45'],
  ['13:00', '13:00', '13:00'], ['14:30', '14:30', '14:30'], ['15:45', '15:45', '15:45'], ['16:15', '16:15', '16:15'],
  ['17:30', '17:30', '17:30'], ['18:45', '18:45', '18:45'], ['19:15', '19:15', '19:15'], ['20:30', '20:30', '20:30'],
  ['6 AM', 'alas-sais ng umaga', '06:00'], ['7 AM', 'alas-siyete ng umaga', '07:00'], ['8 AM', 'alas-otso ng umaga', '08:00'],
  ['9:30 AM', 'alas-nuwebe y medya ng umaga', '09:30'], ['1:20 PM', 'ala-una beinte ng hapon', '13:20'],
  ['2:10 PM', 'alas-dos diyes ng hapon', '14:10'], ['3:40 PM', 'alas-tres kuwarenta ng hapon', '15:40'],
  ['5:05 PM', 'alas-singko singko ng hapon', '17:05'], ['7:50 PM', 'alas-siyete singkwenta ng gabi', '19:50'],
]

const cases = examples.flatMap(([enTime, filTime, start], i) => {
  const seats = 8 + (i % 20)
  return [
    { id: `blind-time-${i + 1}-en`, language: 'en', message: `Find a room tomorrow at ${enTime} for ${seats} people.`, expected: { type: 'query', date: '2030-01-08', start, capacity: seats } },
    { id: `blind-time-${i + 1}-fil`, language: 'fil', message: `Pahanap ng silid bukas nang ${filTime}, para sa ${seats} tao.`, expected: { type: 'query', date: '2030-01-08', start, capacity: seats } },
    { id: `blind-time-${i + 1}-taglish`, language: 'taglish', message: `Room bukas at ${enTime} sana, ${seats} kami.`, expected: { type: 'query', date: '2030-01-08', start, capacity: seats } },
  ]
})

if (cases.length < 100 || new Set(cases.map(c => c.id)).size !== cases.length) throw new Error('Blind evaluation set must contain at least 100 unique cases')
export { cases }
