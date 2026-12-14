# Autentifikatsiya (production'dan oldin majburiy)

Status: needs-triage
Blocked by: 11

Spec: `../spec.md` (Q28)

## Muammo

Hozir actor faqat `x-user-id` sarlavhasidan olinadi. 01-tiketdagi barcha ruxsatlarni sarlavhani almashtirib chetlab o'tish mumkin, frontenddagi rol almashtirgich esa istalgan rolni beradi.

## Qilinadigan ish (alohida grilling kerak)

- Login usuli (parol + token, SSO va h.k.), parolni tiklash, sessiya muddati.
- `ActorAccessPipe` actorni tokendan oladi; `x-user-id` faqat dev rejimida qoladi yoki o'chiriladi.
- Frontend: login sahifasi, rol almashtirgich faqat dev rejimida.
- `pending_hire` va `dismissed` xodim kira olmaydi.

## Tayyor bo'lganda

- Production build'da `x-user-id` sarlavhasi e'tiborsiz qoldiriladi.
