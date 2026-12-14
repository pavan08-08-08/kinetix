# KinetiX squat model report

Reps: 50. People: 3 (p1, p2, p3). Validation: leave-one-person-out, so every score is on a person the model did not train on.

**Warning: fewer than 4 people. Weak evidence.**

| Method | Macro precision | Macro recall | Macro F1 | False alert rate | Miss rate |
|---|---|---|---|---|---|
| Rules | 0.511 | 0.472 | 0.428 | 0.000 | 0.808 |
| Random Forest | 0.822 | 0.776 | 0.794 | 0.125 | 0.269 |
| Gradient Boosting | 0.736 | 0.641 | 0.664 | 0.125 | 0.462 |

False alert rate = good squats flagged as bad. Miss rate = bad squats passed as good.

## Rules
Class order ['forward_lean', 'good', 'knees_in']. Precision [1.0, 0.533, 0.0], recall [0.417, 1.0, 0.0], F1 [0.588, 0.696, 0.0]

Confusion matrix (rows true, columns predicted):
```
[[ 5  7  0]
 [ 0 24  0]
 [ 0 14  0]]
```

## Random Forest
Class order ['forward_lean', 'good', 'knees_in']. Precision [0.8, 0.75, 0.917], recall [0.667, 0.875, 0.786], F1 [0.727, 0.808, 0.846]

Confusion matrix (rows true, columns predicted):
```
[[ 8  4  0]
 [ 2 21  1]
 [ 0  3 11]]
```

## Gradient Boosting
Class order ['forward_lean', 'good', 'knees_in']. Precision [0.571, 0.636, 1.0], recall [0.333, 0.875, 0.714], F1 [0.421, 0.737, 0.833]

Confusion matrix (rows true, columns predicted):
```
[[ 4  8  0]
 [ 3 21  0]
 [ 0  4 10]]
```

## Decision
Random Forest is used only if macro F1 is at least 0.03 above the rules AND its false alert rate is no more than 0.02 above the rules.
**useModel = False**. classifySquat returns null and the rules are used.

Training: scikit-learn (Random Forest). Limits: small dataset, few people. This classifies the pattern of a rep. It is not a diagnosis and does not predict injury.

## What the model relies on
| Feature | Importance |
|---|---|
| kneeAngleMin | 0.48 |
| durationSec | 0.27 |
| trunkInclinationMax | 0.15 |
| kneeAnkleRatioMin | 0.07 |
| leftRightDiff | 0.03 |

Mean of each feature per label (check that only the intended mistake differs between labels):

| label        |   kneeAngleMin |   trunkInclinationMax |   kneeAnkleRatioMin |   leftRightDiff |   durationSec |
|:-------------|---------------:|----------------------:|--------------------:|----------------:|--------------:|
| forward_lean |          96.27 |                 41.82 |                0.5  |            6.87 |          0.89 |
| good         |          76.13 |                 28.11 |                0.61 |            7.57 |          1.01 |
| knees_in     |          37.73 |                 27.43 |                0.6  |            8.69 |          1.21 |

**Caution: the model relies mostly on kneeAngleMin (48%).** If the labels differ in kneeAngleMin only because of how the videos were recorded (not because of the mistake itself), the model will not generalise. Treat its score as optimistic.