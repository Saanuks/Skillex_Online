import uuid
import random

categories = {
    "Programming": ["Python", "JavaScript", "Java", "C++", "Ruby", "Go", "Rust", "Swift", "Kotlin", "TypeScript"],
    "Data Science": ["Machine Learning", "Data Analysis", "SQL", "Pandas", "Deep Learning", "TensorFlow", "Computer Vision", "NLP", "Statistics", "Data Visualization"],
    "Web Development": ["React", "Angular", "Vue", "Node.js", "Django", "Spring Boot", "HTML/CSS", "GraphQL", "REST APIs", "Web Security"],
    "Cloud & DevOps": ["AWS", "Docker", "Kubernetes", "Linux", "CI/CD", "Terraform", "Azure", "GCP", "Bash Scripting", "Ansible"],
    "Design & UX": ["UI Design", "UX Research", "Figma", "Adobe XD", "Typography", "Color Theory", "Prototyping", "Wireframing", "Interaction Design", "Accessibility"],
    "Business & Product": ["Agile", "Scrum", "Product Management", "Marketing", "SEO", "Sales", "Business Analysis", "Leadership", "Public Speaking", "Negotiation"],
    "Cybersecurity": ["Ethical Hacking", "Cryptography", "Network Security", "Penetration Testing", "Malware Analysis", "Incident Response", "Forensics", "Risk Management", "IAM", "Cloud Security"],
    "Mobile Development": ["iOS Development", "Android Development", "Flutter", "React Native", "Mobile UI", "App Deployment", "Mobile Security", "ARKit", "Core Data", "Jetpack Compose"],
    "Game Development": ["Unity", "Unreal Engine", "C#", "Game Physics", "3D Modeling", "Game AI", "Level Design", "Shader Programming", "Multiplayer Net", "Godot"],
    "Finance": ["Accounting", "Financial Modeling", "Corporate Finance", "Investing", "Cryptocurrency", "Blockchain", "Economics", "Taxation", "Quantitative Finance", "Banking"]
}

difficulties = ["Beginner", "Intermediate", "Advanced"]

queries = []
queries.append("TRUNCATE TABLE public.path_module CASCADE;")
queries.append("TRUNCATE TABLE public.path_template CASCADE;")
queries.append("TRUNCATE TABLE public.question_bank CASCADE;")
queries.append("TRUNCATE TABLE public.skill CASCADE;")
queries.append("")

for cat, skills in categories.items():
    for skill in skills:
        skill_id = str(uuid.uuid4())
        queries.append(f"INSERT INTO public.skill (skill_id, skill_name, category) VALUES ('{skill_id}', '{skill}', '{cat}');")
        
        for diff in difficulties:
            path_id = str(uuid.uuid4())
            pts = {"Beginner": 20, "Intermediate": 40, "Advanced": 80}
            ttl = f"{diff} {skill} Mastery"
            val = f"'{path_id}', '{skill_id}', '{diff}', '{ttl}', {pts[diff]}"
            queries.append(f"INSERT INTO public.path_template (path_id, skill_id, difficulty_level, title, base_duration_hours) VALUES ({val});")
            
            # Generate Modules
            num_modules = random.randint(5, 8)
            for i in range(num_modules):
                m_title = f"{diff} {skill} Module {i+1}"
                dur = random.randint(2, max(3, pts[diff] // num_modules))
                is_core = 'true' if i < 2 else ('false' if random.random() > 0.3 else 'true')
                queries.append(f"INSERT INTO public.path_module (path_id, module_title, duration_hours, order_num, is_core) VALUES ('{path_id}', '{m_title}', {dur}, {i+1}, {is_core});")
            
            # Generate Questions (10 per difficulty per skill = ~3000 questions total)
            for q in range(10):
                txt = f"What is a core concept of {skill} at the {diff} level? (Question {q+1})"
                opts = [f"Concept {skill} A", f"Concept {skill} B", f"Concept {skill} C", f"None of the above"]
                ans = random.choice(['A', 'B', 'C', 'D'])
                q_vals = f"'{skill_id}', '{diff}', '{txt}', '{opts[0]}', '{opts[1]}', '{opts[2]}', '{opts[3]}', '{ans}'"
                queries.append(f"INSERT INTO public.question_bank (skill_id, difficulty_level, question_text, option_a, option_b, option_c, option_d, correct_option) VALUES ({q_vals});")

chunk_size = 1000
num_chunks = (len(queries) + chunk_size - 1) // chunk_size

for i in range(num_chunks):
    chunk = queries[i * chunk_size:(i + 1) * chunk_size]
    with open(f'seed_part_{i+1}.sql', 'w', encoding='utf-8') as f:
        f.write("\n".join(chunk))

print(f"Generated {num_chunks} files (seed_part_1.sql, seed_part_2.sql, etc) successfully with ~100 skills, ~300 paths, ~2000 modules, and ~3000 questions!")

