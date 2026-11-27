# Jungle river runner — game spec

High-level spec, built up one wayfinder decision at a time. Terms are defined in [GLOSSARY.md](GLOSSARY.md); hard-to-reverse trade-offs live in [docs/adr/](docs/adr/).

## Movement

Decided in [How should the boat move and feel?](https://github.com/JimmySting/jungle-cruise-runner/issues/5) after play-testing a [throwaway prototype](https://github.com/JimmySting/jungle-cruise-runner/blob/prototype/boat-movement/prototypes/boat-movement.PROTOTYPE.html) (variant 3, "free drifty").

- **Free 2D steering inside the banks.** No lanes. The boat can sit anywhere on the water between the two banks.
- **Momentum and drift.** Steering accelerates the boat; drag bleeds speed off when input stops. The boat feels like a heavy steam launch, not a cursor: it overshoots a little and needs steering ahead of time.
- **The current pushes the boat down-screen.** With no input the boat drifts toward the bottom of the screen. Holding up fights the current to move higher on screen (more time to react to what's coming); down lets the current carry it.
- **Up/down moves the boat on screen; it is not a throttle.** Scroll speed is set by the game, not the player. Difficulty raises it over a run (see zones + difficulty ramp, still to be decided).
- **Banks are soft walls.** Hitting a bank stops the boat and bounces it back a little. Whether bank contact also costs hull health is left to the obstacle catalog.
- **Rejected:** lanes (too stiff for a steamboat on a winding river), steering with no momentum (feels like a cursor), throttle (makes scroll speed a player choice, which tangles the score and difficulty model).

Tuning values (acceleration, drag, current strength, top speed) are decided during the build, not here.
