import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkBreaks from 'remark-breaks';

import api from '../api';
import { getAccessToken } from './access-token-storage';
import replaceMentionsWithName from './replace-mentions-with-name';
import { ActivityTypes } from '../constants/Enums';

const MAX_ACTIVITY_PAGES = 40; // 50 per page -> up to 2000 entries

const escapeHtml = (value) =>
  String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const formatDateTime = (value) => {
  if (!value) {
    return '';
  }

  const date = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const formatDuration = (stopwatch) => {
  if (!stopwatch) {
    return '';
  }

  let total = stopwatch.total || 0;

  if (stopwatch.startedAt) {
    total += Math.floor((Date.now() - new Date(stopwatch.startedAt).getTime()) / 1000);
  }

  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;

  return [hours, minutes, seconds].map((part) => String(part).padStart(2, '0')).join(':');
};

const renderMarkdown = (text, boardMemberships) => {
  if (!text) {
    return '';
  }

  return renderToStaticMarkup(
    React.createElement(
      ReactMarkdown,
      { remarkPlugins: [remarkGfm, remarkBreaks] },
      replaceMentionsWithName(text, boardMemberships),
    ),
  );
};

const fetchAllActivities = async (cardId) => {
  const headers = {
    Authorization: `Bearer ${getAccessToken()}`,
  };

  const activities = [];
  const usersById = new Map();
  let beforeId;

  for (let page = 0; page < MAX_ACTIVITY_PAGES; page += 1) {
    // eslint-disable-next-line no-await-in-loop
    const { items, included } = await api.getActivities(
      cardId,
      {
        withDetails: true,
        ...(beforeId ? { beforeId } : {}),
      },
      headers,
    );

    included.users.forEach((user) => usersById.set(user.id, user));
    activities.push(...items);

    if (items.length < 50) {
      break;
    }

    beforeId = items[items.length - 1].id;
  }

  return activities
    .map((activity) => ({
      ...activity,
      user: usersById.get(activity.userId) || { name: 'Unknown user' },
    }))
    .sort((a, b) => a.createdAt - b.createdAt);
};

const describeActivity = ({ type, data }) => {
  switch (type) {
    case ActivityTypes.CREATE_CARD:
      return `added this card to ${escapeHtml(data.list && data.list.name)}`;
    case ActivityTypes.MOVE_CARD:
      return `moved this card from ${escapeHtml(data.fromList && data.fromList.name)} to ${escapeHtml(
        data.toList && data.toList.name,
      )}`;
    case ActivityTypes.MENTION_CARD: {
      let location = 'description';

      if (data.location === 'task') {
        location = `task ${data.taskName}`;
      } else if (data.location === 'field') {
        location = data.fieldName;
      }

      return `mentioned people in the ${escapeHtml(location)}`;
    }
    case ActivityTypes.DUE_SOON_CARD:
      return 'card is due soon';
    case ActivityTypes.OVERDUE_CARD:
      return 'card is overdue';
    default:
      return escapeHtml(type);
  }
};

const section = (title, body) =>
  body ? `<section><h2>${escapeHtml(title)}</h2>${body}</section>` : '';

const STYLES = `
  @page { size: A4; margin: 16mm 14mm 18mm; }
  * { box-sizing: border-box; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    color: #1f2933; font-size: 11pt; line-height: 1.45; margin: 0;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  header { border-bottom: 3px solid #1f6feb; padding-bottom: 10px; margin-bottom: 16px; }
  .breadcrumb { color: #52606d; font-size: 9pt; text-transform: uppercase; letter-spacing: .04em; }
  h1 { font-size: 20pt; margin: 4px 0 0; }
  h2 {
    font-size: 12pt; margin: 18px 0 8px; padding-bottom: 4px;
    border-bottom: 1px solid #d9e2ec; color: #102a43;
  }
  section { page-break-inside: auto; }
  table.meta { border-collapse: collapse; width: 100%; }
  table.meta th, table.meta td { text-align: left; vertical-align: top; padding: 5px 8px; border-bottom: 1px solid #f0f4f8; }
  table.meta th { width: 28%; color: #52606d; font-weight: 600; }
  .label {
    display: inline-block; padding: 1px 8px; margin: 0 4px 3px 0; border-radius: 10px;
    background: #e4e7eb; font-size: 9pt;
  }
  .status-overdue { color: #c62828; font-weight: 600; }
  .status-done { color: #2e7d32; font-weight: 600; }
  .markdown img { max-width: 100%; }
  .markdown p { margin: 0 0 6px; }
  .markdown pre, .markdown code { background: #f5f7fa; font-size: 9.5pt; }
  .markdown table { border-collapse: collapse; }
  .markdown td, .markdown th { border: 1px solid #d9e2ec; padding: 3px 6px; }
  ul.checklist { list-style: none; padding: 0; margin: 0; }
  ul.checklist li { padding: 3px 0; display: flex; gap: 8px; }
  .box { font-family: "DejaVu Sans", "Segoe UI Symbol", sans-serif; width: 14px; flex: none; }
  li.done .task-name { color: #7b8794; text-decoration: line-through; }
  .progress { color: #52606d; font-size: 9.5pt; margin-bottom: 6px; }
  table.list { border-collapse: collapse; width: 100%; font-size: 10pt; }
  table.list th, table.list td { text-align: left; padding: 4px 8px; border-bottom: 1px solid #e4e7eb; }
  table.list th { background: #f5f7fa; }
  .activity { padding: 6px 0; border-bottom: 1px solid #f0f4f8; page-break-inside: avoid; }
  .activity-head { font-size: 9.5pt; color: #52606d; }
  .activity-head strong { color: #1f2933; }
  .comment { margin-top: 4px; padding: 6px 10px; background: #f5f7fa; border-left: 3px solid #9fb3c8; }
  .empty { color: #7b8794; font-style: italic; }
  footer { margin-top: 24px; padding-top: 8px; border-top: 1px solid #d9e2ec; color: #7b8794; font-size: 8.5pt; }
`;

const buildHtml = ({
  name,
  description,
  dueDate,
  stopwatch,
  projectName,
  boardName,
  listName,
  users,
  labels,
  tasks,
  attachments,
  cardFields,
  activities,
  boardMemberships,
  exportedBy,
  exportedAt,
}) => {
  const completedTasks = tasks.filter((task) => task.isCompleted).length;
  const allTasksDone = tasks.length > 0 && completedTasks === tasks.length;
  const isOverdue = dueDate && dueDate < exportedAt && !allTasksDone;

  const metaRows = [
    ['Status (list)', escapeHtml(listName || '—')],
    ['Assigned to', users.length > 0 ? users.map((user) => escapeHtml(user.name)).join(', ') : '—'],
    [
      'Labels',
      labels.length > 0
        ? labels
            .map((label) => `<span class="label">${escapeHtml(label.name || label.color)}</span>`)
            .join('')
        : '—',
    ],
    [
      'Due date',
      dueDate
        ? `${escapeHtml(formatDateTime(dueDate))}${
            isOverdue ? ' <span class="status-overdue">(overdue)</span>' : ''
          }`
        : '—',
    ],
  ];

  if (stopwatch) {
    metaRows.push(['Time tracked', escapeHtml(formatDuration(stopwatch))]);
  }

  if (tasks.length > 0) {
    metaRows.push([
      'Checklist',
      `${completedTasks} / ${tasks.length} completed${
        allTasksDone ? ' <span class="status-done">✓ Complete</span>' : ''
      }`,
    ]);
  }

  const metaHtml = `<table class="meta">${metaRows
    .map(([key, value]) => `<tr><th>${escapeHtml(key)}</th><td>${value}</td></tr>`)
    .join('')}</table>`;

  const descriptionHtml = description
    ? `<div class="markdown">${renderMarkdown(description, boardMemberships)}</div>`
    : '<p class="empty">No description.</p>';

  const fieldsHtml =
    cardFields.length > 0
      ? `<table class="meta">${cardFields
          .map(
            (field) =>
              `<tr><th>${escapeHtml(field.name)}</th><td class="markdown">${
                field.value ? renderMarkdown(field.value, boardMemberships) : '—'
              }</td></tr>`,
          )
          .join('')}</table>`
      : '';

  const tasksHtml =
    tasks.length > 0
      ? `<div class="progress">${completedTasks} of ${tasks.length} items completed</div>
         <ul class="checklist">${tasks
           .map(
             (task) =>
               `<li class="${task.isCompleted ? 'done' : ''}"><span class="box">${
                 task.isCompleted ? '☑' : '☐'
               }</span><span class="task-name">${escapeHtml(
                 replaceMentionsWithName(task.name, boardMemberships),
               )}</span></li>`,
           )
           .join('')}</ul>`
      : '';

  const attachmentsHtml =
    attachments.length > 0
      ? `<table class="list"><thead><tr><th>Name</th><th>Added</th></tr></thead><tbody>${attachments
          .map(
            (attachment) =>
              `<tr><td>${escapeHtml(attachment.name)}</td><td>${escapeHtml(
                formatDateTime(attachment.createdAt),
              )}</td></tr>`,
          )
          .join('')}</tbody></table>`
      : '';

  const activitiesHtml =
    activities.length > 0
      ? activities
          .map((activity) => {
            const when = escapeHtml(formatDateTime(activity.createdAt));
            const who = `<strong>${escapeHtml(activity.user.name)}</strong>`;

            if (activity.type === ActivityTypes.COMMENT_CARD) {
              return `<div class="activity"><div class="activity-head">${who} commented · ${when}</div>
                <div class="comment markdown">${renderMarkdown(
                  activity.data && activity.data.text,
                  boardMemberships,
                )}</div></div>`;
            }

            return `<div class="activity"><div class="activity-head">${who} ${describeActivity(
              activity,
            )} · ${when}</div></div>`;
          })
          .join('')
      : '<p class="empty">No comments or activity.</p>';

  const breadcrumb = [projectName, boardName].filter(Boolean).map(escapeHtml).join(' / ');

  return `<!doctype html>
<html><head><meta charset="utf-8">
<title>${escapeHtml(`${name} - ${exportedAt.toISOString().slice(0, 10)}`)}</title>
<style>${STYLES}</style></head>
<body>
  <header>
    ${breadcrumb ? `<div class="breadcrumb">${breadcrumb}</div>` : ''}
    <h1>${escapeHtml(name)}</h1>
  </header>
  ${section('Details', metaHtml)}
  ${section('Description', descriptionHtml)}
  ${section('Custom fields', fieldsHtml)}
  ${section('Checklist', tasksHtml)}
  ${section('Attachments', attachmentsHtml)}
  ${section('Comments & activity history', activitiesHtml)}
  <footer>
    Exported ${escapeHtml(formatDateTime(exportedAt))}${
      exportedBy ? ` by ${escapeHtml(exportedBy)}` : ''
    }
  </footer>
</body></html>`;
};

const waitForImages = (doc) =>
  Promise.all(
    Array.from(doc.images).map((image) =>
      image.complete
        ? Promise.resolve()
        : new Promise((resolve) => {
            image.addEventListener('load', resolve);
            image.addEventListener('error', resolve);
          }),
    ),
  );

const printHtml = (html) =>
  new Promise((resolve) => {
    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    Object.assign(iframe.style, {
      position: 'fixed',
      right: '0',
      bottom: '0',
      width: '0',
      height: '0',
      border: '0',
    });
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(html);
    doc.close();

    const timeout = new Promise((r) => {
      setTimeout(r, 5000);
    });

    Promise.race([waitForImages(doc), timeout]).then(() => {
      // Some browsers use the top document title as the default PDF filename
      const previousTitle = document.title;
      document.title = doc.title;

      iframe.contentWindow.focus();
      iframe.contentWindow.print(); // blocks until the print dialog closes in most browsers

      document.title = previousTitle;
      // Keep the iframe alive briefly for browsers with a non-blocking print dialog
      setTimeout(() => iframe.remove(), 60000);
      resolve();
    });
  });

export default async (card) => {
  const activities = await fetchAllActivities(card.cardId);

  const html = buildHtml({
    ...card,
    activities,
    exportedAt: new Date(),
  });

  await printHtml(html);
};
