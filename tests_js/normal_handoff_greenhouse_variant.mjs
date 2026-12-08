export const greenhouseQuestions = Object.freeze({
  'work-mode': 'Which collaboration arrangement works for you?',
  timezone: 'Which time zone can you overlap with?',
  office: 'Which fictional office can you attend?',
});

export const greenhouseAnswers = Object.freeze({
  remote: Object.freeze({ 'work-mode': 'remote', timezone: 'UTC-07:00' }),
  onsite: Object.freeze({ 'work-mode': 'onsite', office: 'Juniper Office' }),
});

export const greenhouseAnswerKey = (mode, field) => `simulator-${mode}-${field}`;

export async function seedGreenhouseAnswers({ cli, file }) {
  for (const [mode, answers] of Object.entries(greenhouseAnswers)) {
    for (const [field, value] of Object.entries(answers)) {
      await cli('store', 'answer-put', '--input', await file({
        key: greenhouseAnswerKey(mode, field), question: greenhouseQuestions[field], state: 'confirmed', scope: { arrangement: mode }, value,
      }));
    }
  }
}

export const greenhouseQuestionFields = `
<fieldset id="role-questions" hidden disabled>
  <legend>Role questions</legend>
  <label for="work-mode">${greenhouseQuestions['work-mode']}</label>
  <select id="work-mode" name="work-mode" required>
    <option value="">Choose an arrangement</option>
    <option value="remote">Remote collaboration</option>
    <option value="onsite">Office collaboration</option>
  </select>
  <label hidden>${greenhouseQuestions.timezone}<input id="timezone" name="timezone" required disabled></label>
  <label hidden>${greenhouseQuestions.office}<input id="office" name="office" required disabled></label>
</fieldset>`;

export const greenhouseStepScript = `
  const questions = document.querySelector('#role-questions');
  if (questions) {
    const workMode = document.querySelector('#work-mode');
    workMode.addEventListener('change', () => {
      for (const [id, mode] of [['timezone','remote'], ['office','onsite']]) {
        const field = document.getElementById(id);
        field.disabled = workMode.value !== mode;
        field.parentElement.hidden = field.disabled;
      }
    });
  }
  function advanceToQuestions() {
    if (!questions?.disabled) return false;
    questions.disabled = false;
    questions.hidden = false;
    document.querySelector('#contact').hidden = true;
    document.querySelector('#stage').textContent = 'Role questions';
    document.querySelector('#continue').textContent = 'Review application';
    return true;
  }
`;
