import {lessons} from './dicks-lessons.js';
import {rawlingLessons} from './rawling-lessons.js';

export const dicksBook = {
  view: 'practice', author: 'Мэттью Дикс', title: 'Как рассказывать истории',
  progressPrefix: 'zametila.v1/practice-dicks/', lessons
};

export const rawlingBook = {
  view: 'rawling', author: 'Стив Роулинг', title: 'Я хочу больше идей',
  progressPrefix: 'zametila.v1/practice-rawling/', lessons: rawlingLessons
};
