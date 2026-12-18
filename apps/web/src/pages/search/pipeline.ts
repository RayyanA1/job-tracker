import { isOpportunity, type Application, type Career } from '@tracker/shared';

export function localDate(now = new Date()) {
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
}
export function priorityTitle(role: string, career?: Career) {
  return (
    career?.priorityRoles.some((title) =>
      role.toLowerCase().includes(title.toLowerCase()),
    ) ?? false
  );
}
export function openRoles(items: Application[], career?: Career) {
  return items
    .filter(
      (a) =>
        isOpportunity(a.status) && !['Dismissed', 'Expired'].includes(a.status),
    )
    .sort(
      (a, b) =>
        Number(priorityTitle(b.role, career)) -
          Number(priorityTitle(a.role, career)) ||
        (b.rating ?? 0) - (a.rating ?? 0) ||
        b.updatedAt.localeCompare(a.updatedAt),
    );
}
export function agenda(items: Application[], today: string) {
  return items
    .flatMap((a) => {
      if (
        ![
          'Discovered',
          'Shortlisted',
          'Preparing',
          'Applied',
          'Interviewing',
          'Offer',
        ].includes(a.status)
      )
        return [];
      const tasks = [];
      if (a.nextAction)
        tasks.push({
          id: a.id,
          company: a.company,
          text: a.nextAction,
          date: a.nextActionDate,
        });
      if (isOpportunity(a.status) && a.deadline)
        tasks.push({
          id: a.id,
          company: a.company,
          text: 'Apply for ' + a.role,
          date: a.deadline,
        });
      for (const stage of a.stages) {
        if (
          stage.date >= today &&
          ['Scheduled', 'Planned'].includes(stage.status)
        )
          tasks.push({
            id: a.id,
            company: a.company,
            text: stage.name,
            date: stage.date,
          });
      }
      return tasks;
    })
    .sort((a, b) =>
      (a.date || '9999-12-31').localeCompare(b.date || '9999-12-31'),
    );
}
