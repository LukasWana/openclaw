# Brandboost Dessert Promo Skill

This skill generates dessert promotion graphics for social media using AI image generation.

## Usage

Run the skill with:
```
openclaw run brandboost-dessert-promo --description "tvarohový koláč" --price 45
```

## Configuration

Ensure you have Qwen provider configured:
```
openclaw provider set qwen --api-key [YOUR_QWEN_KEY]
```

## Notes

- This skill uses the `qwen-image-layered` model for image generation.
- Output is saved to the specified file (default: ./dessert-promo.png).