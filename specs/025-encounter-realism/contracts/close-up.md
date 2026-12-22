# Contract: close-up debug values

For tests and debugging, extending specs/016 and 024 (`window` values, set every frame on the globe):

- `__SANTA_MODEL__.sizePx`: the team length actually drawn, enlargement included.
- `__SANTA_MODEL__.closeUp`: the enlargement, 0..1.
- `__SANTA_MAP_CENTER__`: during a close-up the aim, which is not the gift-bringer's position.
- `__SANTA_MAP_ZOOM__`: one level above the follow zoom during a close-up.

`__SANTA_REFRESHMENT__`, `__SANTA_ENCOUNTER__` and all `data-*` attributes are unchanged.
