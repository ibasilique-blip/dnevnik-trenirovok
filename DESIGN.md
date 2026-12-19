---
name: Дневник
description: Личный дневник тренировок с планом, записью подходов и таймером отдыха.
colors:
  bg: "#141717"
  elev: "#202525"
  field: "#292e2e"
  line: "#383e3d"
  text: "#f4f6f3"
  muted: "#b2bcb9"
  accent: "#6bcfcb"
  accent-press: "#50afad"
  accent-hover: "#8adcd7"
  anatomy-secondary: "#438b92"
  anatomy-selection: "#223d3e"
  reserve-line: "#576463"
  reserve-ring: "#6d7e7d"
  emphasis: "#20413f"
  highlight: "#a2e6e0"
  ink: "#102121"
  danger: "#f1a6b4"
typography:
  display:
    fontFamily: '"Golos Text", -apple-system, BlinkMacSystemFont, sans-serif'
    fontSize: "2.375rem"
    fontWeight: 610
    lineHeight: 1.12
    letterSpacing: "-0.04em"
  headline:
    fontFamily: '"Golos Text", -apple-system, BlinkMacSystemFont, sans-serif'
    fontSize: "1.75rem"
    fontWeight: 600
    lineHeight: 1.12
    letterSpacing: "-0.035em"
  title:
    fontFamily: '"Golos Text", -apple-system, BlinkMacSystemFont, sans-serif'
    fontSize: "1.375rem"
    fontWeight: 600
    lineHeight: 1.14
    letterSpacing: "-0.03em"
  body:
    fontFamily: '"Golos Text", -apple-system, BlinkMacSystemFont, sans-serif'
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.42
    letterSpacing: "-0.01em"
  label:
    fontFamily: '"Golos Text", -apple-system, BlinkMacSystemFont, sans-serif'
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.3
    letterSpacing: "-0.01em"
  action:
    fontFamily: '"Golos Text", -apple-system, BlinkMacSystemFont, sans-serif'
    fontSize: "1.125rem"
    fontWeight: 610
    lineHeight: 1.42
    letterSpacing: "-0.022em"
  timer:
    fontFamily: '"Golos Text", -apple-system, BlinkMacSystemFont, sans-serif'
    fontSize: "5.75rem"
    fontWeight: 550
    lineHeight: 1.12
    letterSpacing: "-0.04em"
rounded:
  radius: "12px"
  pick: "9px"
  adjust: "10px"
  mark: "50%"
spacing:
  space: "20px"
  nav: "68px"
  measure: "728px"
  wide: "1152px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.ink}"
    typography: "{typography.action}"
    rounded: "{rounded.radius}"
    padding: "0 16px"
    width: "100%"
  button-primary-press:
    backgroundColor: "{colors.accent-press}"
  button-primary-hover:
    backgroundColor: "{colors.accent-hover}"
  button-ghost:
    backgroundColor: "{colors.field}"
    textColor: "{colors.text}"
    rounded: "{rounded.radius}"
    padding: "0 16px"
  button-danger:
    backgroundColor: "{colors.field}"
    textColor: "{colors.danger}"
    rounded: "{rounded.radius}"
    padding: "0 16px"
    width: "100%"
  button-tiny:
    backgroundColor: "{colors.field}"
    textColor: "{colors.text}"
    rounded: "{rounded.radius}"
    padding: "0 12px"
  field:
    backgroundColor: "{colors.field}"
    textColor: "{colors.text}"
    rounded: "{rounded.radius}"
    padding: "8px 16px"
    width: "100%"
  tabbar:
    backgroundColor: "{colors.bg}"
    textColor: "{colors.muted}"
    width: "100%"
  tabbar-current:
    textColor: "{colors.accent}"
  rir:
    backgroundColor: "{colors.field}"
    textColor: "{colors.text}"
    rounded: "{rounded.pick}"
  rir-selected:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.bg}"
  entry:
    textColor: "{colors.text}"
    width: "100%"
    padding: "14px 0"
  card:
    padding: "16px 0"
    textColor: "{colors.text}"
  plates:
    width: "100%"
---

# Design System: Дневник

## Overview

**Creative North Star** — «Четыре диска»

Четыре диска штанги стоят по диагонали. По бирюзовому диску видно место тренировки в цикле. Геометрия Баухауса повторяется в круглых номерах, тонких линиях суперсетов и прямоугольниках шкалы подходов.

После перерыва человеку нужно быстро вспомнить, где он остановился. Вместо дисков в начатой тренировке появляются название упражнения, номер подхода и шкала прогресса. Кнопка продолжения остаётся на месте.

**Key Characteristics**

- На экране записи виден один подход и подсказка о следующем.
- Табличные цифры удерживают вес и время на одной оси.
- У текущего упражнения есть бирюзовая метка и подпись «Сейчас».

## Colors

Графитовый фон объединяет план и управление. Светлые цифры читаются издалека.

### Primary

Бирюзовый выделяет главный шаг, выбранный диск, активный раздел и фокус. У главной кнопки тёмная надпись. При наведении фон светлеет, при нажатии пальцем темнеет.

### Secondary

Розовый выделяет текст ошибки и действие удаления. Рядом с подтверждением объясните, какие записи исчезнут.

Повторы и секунды вводят в поле с кнопками «−» и «+». Запас выбирают на круглой шкале. Для каждой стороны показаны оба значения.

### Neutral

Поля светлее фона диалога. Тёплый белый выделяет названия, вес и выбранное число повторов. Серый оставляет подсказки и единицы измерения на втором плане.

## Typography

Файл Golos Text входит в состав приложения. Системный гротеск подхватывает текст во время загрузки. Вес, повторы, результаты и таймер используют табличные цифры.

### Hierarchy

- **Display** обозначает тренировку. На экранах до 375 px заголовок сжимается до 2rem, от 900 px растёт до 2.875rem, от 1080 px до 3.25rem.
- **Headline** называет упражнение в работе. **Title** вводит список упражнений или точку возврата.
- **Body** подходит для пояснений. **Label** связывает количество подходов с диапазоном повторов в строке плана.
- **Action** выделяет короткое действие. **Timer** отдаёт крупным цифрам центр экрана отдыха.

## Layout

На телефоне план идёт одной колонкой. Главная кнопка закреплена над четырьмя вкладками с учётом нижней безопасной области. Нижний отступ позволяет прокрутить последнюю строку выше кнопки. Во время подхода вкладки уступают место записи.

До 359 px боковые поля сокращаются до 14 px. От 900 px они вырастают до 28 px, навигация переходит в шапку, а сводка и план делят широкий контейнер в пропорции 0,83 к 1,17 с промежутком 7,7%. От 960 px инструкция и ввод занимают две колонки с промежутком 8%.

## Elevation & Depth

Интерфейс плоский, без теней. Разделители толщиной 1 px группируют строки. Выбор тренировки открывается на более светлом фоне с затемнением страницы на 68%. Диски перекрываются, обод и канавки показывают их толщину.

## Shapes

Круглые номера диаметром 32 px образуют ось суперсета. Линия соединяет края соседних номеров. У прямоугольных кнопок и полей одинаковые скругления, у числовых клавиш углы чуть острее. До 600 px окно выбора тренировки примыкает к нижнему краю, на более широких экранах располагается по центру.

## Components

- **Диски.** В SVG один диск на каждую тренировку. Общий наклон −19°. Выбор меняет заливку и контур за 250 мс. Название тренировки доступно отдельно от рисунка.
- **Строка плана.** Вся строка открывает детали. Слева стоят номер и название, справа вес и стрелка. Выполненное упражнение получает галочку. Минимальная высота на телефоне 75 px.
- **Кнопки.** Основная кнопка занимает ширину колонки, обычно от 60 px в высоту. Вспомогательные кнопки занимают от 48 px, компактные от 44 px. Недоступные кнопки имеют непрозрачность 50%. Фокус отмечен бирюзовой обводкой 2 px с отступом 3 px.
- **Запись.** Вес можно изменить кнопками «−» и «+» или ввести вручную. В ряду «Запас» выбранное значение получает светлую заливку и более жирные цифры. Ошибка над кнопкой «Подход готов» указывает, что заполнить.
- **Отдых.** Под таймером стоят кнопки «−15 с» и «+30 с». Ниже видны следующее упражнение и его план. Кнопка «Исправить прошлый подход» возвращает к записи.
- **Итоги.** Прозрачные блоки разделены линиями. Рекомендации тренера показаны словами «Увеличиваем вес», «Оставляем вес» или «Закрепляем вес».

## Do's and Don'ts

### Do:

- **Do** Сохраняйте связь между номерами 1a и 1b при переносе длинного названия.
- **Do** Показывайте левую и правую стороны отдельно и подписывайте разницу.
- **Do** Отключайте переходы при включённом режиме уменьшения движения.

### Don't:

- **Don't** Не уменьшайте шрифт в полях ввода ниже 16 px.
- **Don't** Не заменяйте текст текущего шага одним цветом.
- **Don't** Не закрывайте последний пункт плана закреплённой кнопкой.
