## Field Mapping Reference

| Profile Field | Common Form Labels |
|--------------|-------------------|
| firstName | First Name, Given Name, First |
| lastName | Last Name, Family Name, Surname, Last |
| email | Email, Email Address, E-mail |
| phone | Phone, Phone Number, Mobile, Cell |
| location.city | City |
| location.state | State, Province, State/Province |
| location.zip | Zip, Postal Code, ZIP Code |
| location.country | Country |
| linkedInUrl | LinkedIn, LinkedIn URL, LinkedIn Profile |
| githubUrl | GitHub, GitHub Profile |
| portfolioUrl | Portfolio, Portfolio URL |
| websiteUrl | Website, Personal Website |
| workHistory[0].company | Current Company, Most Recent Employer, Company |
| workHistory[0].title | Current Title, Job Title, Position, Title |
| education[0].school | School, University, College, Institution |
| education[0].degree | Degree, Degree Type |
| education[0].field | Major, Field of Study, Concentration |

Use `links.linkedin`, `links.github`, `links.portfolio` and `links.website` for the respective visible fields, even when optional. Give distinct fields of the same kind stable numeric suffixes after the first, such as `links.website.2` and `links.website.3`. Reuse an ID across steps only for the same logical field. Verify the link belongs to the applicant and fits the label. A GitHub profile does not automatically answer Website. Use an alternative only when the form explicitly accepts it and current approval covers it, or the owner chooses it for that field. A one-form choice never changes saved facts.

For a Website field with no confirmed website, read `applicationPreferences.websiteFallback` only with a current user stamp at `/applicationPreferences/websiteFallback`. Respect a current owner override first. With `github` use the confirmed GitHub URL only where accepted, under current fill authority. Never substitute it for a dedicated personal site or a portfolio requirement. With `blank` skip an optional website as `owner_declined`. Treat missing, untrusted or unknown choices as `ask`. Keep unresolved required fields for the owner and include optional questions in review.

For recurring application questions, classify "Have you ever worked here
before?", "Are you a former employee?", and employer-named variants as
`prior_employment`. Match a confirmed generic `{}` answer only when the owner's
stated rule applies to the employer and the live wording does not broaden the
question (for example, to contractor or any-capacity work). Use the observed
employer as a narrower scope when the answer is employer-specific. Do not label
these questions `employment_history`; that would prevent reuse of the saved
prior-employment answer.

For a U.S. veteran-status menu, use the accepted answer's structured
`answerIntent.status` when present. Map `not_a_veteran` only to an option that
explicitly says the applicant is not a veteran; map
`veteran_not_protected` only to an option that explicitly says the applicant
is a veteran but not protected; map `protected_veteran` only to an explicitly
protected-veteran option; and map `decline_to_identify` only to a decline or
prefer-not-to-answer option. Read the live option text and verify the selected
state. If the record has no structured intent, a phrase such as “not a
protected veteran” is insufficient to choose between veteran and non-veteran
options: ask the owner once, save the precise answer with permission, then
resume. A matched question alias is evidence about the question, not proof
that an option has the same meaning.

---
