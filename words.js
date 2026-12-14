const groups = [
  {
    forms: {best: 'Лучший', worst: 'Худший', first: 'Первый', last: 'Последний'},
    words: [
      'концерт', 'подарок', 'праздник', 'урок', 'экзамен', 'разговор', 'ужин', 'завтрак',
      'спектакль', 'фильм', 'поход', 'перелёт', 'маршрут', 'отель', 'ресторан', 'торт',
      'костюм', 'велосипед', 'автомобиль', 'рюкзак', 'билет', 'телефон', 'проект', 'заказ',
      'кадр', 'пост', 'совет', 'комплимент', 'питомец', 'сосед'
    ]
  },
  {
    forms: {best: 'Лучшая', worst: 'Худшая', first: 'Первая', last: 'Последняя'},
    words: [
      'поездка', 'встреча', 'прогулка', 'экскурсия', 'вечеринка', 'игра', 'тренировка',
      'репетиция', 'выставка', 'песня', 'книга', 'фотография', 'съёмка', 'камера',
      'открытка', 'игрушка', 'покупка', 'находка', 'работа', 'командировка', 'квартира',
      'стрижка', 'очередь', 'переписка', 'новость', 'шутка', 'примерка', 'школа',
      'презентация', 'просьба'
    ]
  },
  {
    forms: {best: 'Лучшее', worst: 'Худшее', first: 'Первое', last: 'Последнее'},
    words: [
      'путешествие', 'приключение', 'свидание', 'знакомство', 'выступление', 'интервью',
      'письмо', 'сообщение', 'задание', 'решение', 'обещание', 'открытие',
      'угощение', 'соревнование', 'занятие', 'приглашение'
    ]
  }
];
const words = groups.flatMap(group => group.words);
const formsByWord = new Map(groups.flatMap(group => group.words.map(word => [word.replaceAll('ё', 'е'), group.forms])));
const seenKey = 'zametila.word-deck.v1';
let seen = [];
let storageAvailable = true;

export function nextWord() {
  if (storageAvailable) {
    try {
      const stored = JSON.parse(localStorage.getItem(seenKey));
      seen = Array.isArray(stored) ? stored.filter(word => words.includes(word)) : [];
    } catch { storageAvailable = false; }
  }

  let choices = words.filter(word => !seen.includes(word));
  if (!choices.length) {
    const previous = seen[seen.length - 1];
    choices = words.filter(word => word !== previous);
    seen = [];
  }
  const word = choices[Math.floor(Math.random() * choices.length)];
  seen.push(word);
  if (storageAvailable) {
    try { localStorage.setItem(seenKey, JSON.stringify(seen)); }
    catch { storageAvailable = false; }
  }
  return word;
}

export function promptLabel(value, key, fallback) {
  const word = value.trim().normalize('NFC').toLocaleLowerCase('ru');
  const forms = formsByWord.get(word.replaceAll('ё', 'е'));
  return forms ? forms[key] + ' ' + word : fallback;
}
