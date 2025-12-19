
import React, { useState, useRef, useEffect } from 'react';
import { Rubric, Criterion } from '../types';
import { Plus, Trash2, Save, FileText, Upload, Loader2, Info, Eraser, Book, ChevronDown, Check, X } from 'lucide-react';
import { parseRubric } from '../services/geminiService';
import mammoth from 'mammoth';

interface RubricEditorProps {
  initialRubric: Rubric;
  onSave: (rubric: Rubric) => void;
}

export const RubricEditor: React.FC<RubricEditorProps> = ({ initialRubric, onSave }) => {
  const [title, setTitle] = useState(initialRubric.title);
  const [taskDescription, setTaskDescription] = useState(initialRubric.taskDescription || '');
  const [criteria, setCriteria] = useState<Criterion[]>(initialRubric.criteria);
  const [isImporting, setIsImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // CRUD / Library State
  const [savedRubrics, setSavedRubrics] = useState<Rubric[]>([]);
  const [showLibrary, setShowLibrary] = useState(false);

  useEffect(() => {
    // Load rubrics from LocalStorage on mount
    const stored = localStorage.getItem('rubric_library');
    if (stored) {
      try {
        setSavedRubrics(JSON.parse(stored));
      } catch (e) {
        console.error("Failed to load saved rubrics", e);
      }
    }
  }, []);

  const saveToLibrary = () => {
    if (!title) {
        alert("Please provide a title before saving.");
        return;
    }

    const duplicateIndex = savedRubrics.findIndex(r => r.title === title);
    
    if (duplicateIndex >= 0) {
        if (!window.confirm(`A rubric named "${title}" already exists. Do you want to overwrite it?`)) {
            return;
        }
        
        // Update existing
        const existingId = savedRubrics[duplicateIndex].id;
        const updatedRubric: Rubric = {
            id: existingId,
            title,
            taskDescription,
            criteria,
            updatedAt: Date.now()
        };
        
        const newLibrary = [...savedRubrics];
        newLibrary[duplicateIndex] = updatedRubric;
        setSavedRubrics(newLibrary);
        localStorage.setItem('rubric_library', JSON.stringify(newLibrary));
        alert("Rubric updated in library!");

    } else {
        // Create new
        const newRubric: Rubric = {
            id: crypto.randomUUID(),
            title,
            taskDescription,
            criteria,
            updatedAt: Date.now()
        };
        
        const newLibrary = [...savedRubrics, newRubric];
        setSavedRubrics(newLibrary);
        localStorage.setItem('rubric_library', JSON.stringify(newLibrary));
        alert("Rubric saved to library!");
    }
  };

  const loadFromLibrary = (rubric: Rubric) => {
      if (window.confirm("Load this rubric? Unsaved changes to the current rubric will be lost.")) {
          setTitle(rubric.title);
          setTaskDescription(rubric.taskDescription);
          setCriteria(rubric.criteria);
          setShowLibrary(false);
      }
  };

  const deleteFromLibrary = (id: string, e: React.MouseEvent) => {
      e.stopPropagation();
      if (window.confirm("Permanently delete this rubric from your library?")) {
          const updated = savedRubrics.filter(r => r.id !== id);
          setSavedRubrics(updated);
          localStorage.setItem('rubric_library', JSON.stringify(updated));
      }
  };

  const addCriterion = () => {
    const newCriterion: Criterion = {
      id: crypto.randomUUID(),
      name: '',
      description: '',
      maxScore: 10,
    };
    setCriteria([...criteria, newCriterion]);
  };

  const updateCriterion = (id: string, field: keyof Criterion, value: string | number) => {
    setCriteria(criteria.map(c => 
      c.id === id ? { ...c, [field]: value } : c
    ));
  };

  const removeCriterion = (id: string) => {
    setCriteria(criteria.filter(c => c.id !== id));
  };

  const handleSave = () => {
    onSave({
      ...initialRubric,
      title,
      taskDescription,
      criteria,
    });
  };

  const handleClear = () => {
    if (window.confirm("Are you sure you want to clear all rubric fields?")) {
      setTitle('');
      setTaskDescription('');
      setCriteria([]);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsImporting(true);
    try {
      let content = '';
      let mimeType = file.type;

      if (file.type.startsWith('image/') || file.type === 'application/pdf') {
        // Handle Image or PDF via native Gemini support
        content = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = (ev) => resolve(ev.target?.result as string);
          reader.readAsDataURL(file);
        });
      } else if (file.name.endsWith('.docx')) {
        // Handle Word Doc via Mammoth
        const arrayBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = (ev) => resolve(ev.target?.result as ArrayBuffer);
          reader.onerror = reject;
          reader.readAsArrayBuffer(file);
        });
        
        const result = await mammoth.extractRawText({ arrayBuffer });
        content = result.value;
        mimeType = 'text/plain';
      } else {
        // Assume text for other types
        content = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = (ev) => resolve(ev.target?.result as string);
          reader.readAsText(file);
        });
        mimeType = 'text/plain';
      }

      const parsed = await parseRubric(content, mimeType);
      
      setTitle(parsed.title || 'Imported Rubric');
      if (parsed.taskDescription) {
        setTaskDescription(parsed.taskDescription);
      }
      setCriteria(parsed.criteria.map(c => ({
        id: crypto.randomUUID(),
        name: c.name,
        description: c.description,
        maxScore: c.maxScore
      })));

    } catch (err) {
      console.error(err);
      alert("Failed to parse rubric. Please ensure the file contains clear rubric text.");
    } finally {
      setIsImporting(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const totalPoints = criteria.reduce((acc, c) => acc + Number(c.maxScore), 0);

  return (
    <div className="max-w-5xl mx-auto p-8 bg-white rounded-xl shadow-sm border border-neutral-200">
      <div className="mb-8 border-b border-neutral-100 pb-6 flex flex-col md:flex-row md:items-center justify-between gap-6 relative">
        <div>
          <h2 className="text-3xl font-serif font-bold text-neutral-900 flex items-center gap-3">
            <div className="p-2 bg-neutral-900 rounded-lg">
                <FileText className="w-6 h-6 text-amber-500" />
            </div>
            Setup Rubric
          </h2>
          <p className="text-neutral-500 mt-2 text-lg">Define grading standards and task instructions.</p>
        </div>
        
        <div className="flex items-center gap-2">
            
          {/* Library Dropdown */}
          <div className="relative">
              <button 
                onClick={() => setShowLibrary(!showLibrary)}
                className="flex items-center gap-2 px-4 py-2 bg-neutral-100 text-neutral-700 rounded-lg hover:bg-neutral-200 transition-colors font-bold text-sm border border-neutral-200"
              >
                  <Book size={18} />
                  Rubric Library
                  <ChevronDown size={14} />
              </button>
              
              {showLibrary && (
                  <div className="absolute right-0 top-full mt-2 w-80 bg-white rounded-xl shadow-xl border border-neutral-200 z-50 overflow-hidden">
                      <div className="p-3 border-b border-neutral-100 bg-neutral-50 flex justify-between items-center">
                          <span className="font-bold text-neutral-600 text-xs uppercase tracking-wider">Saved Rubrics</span>
                          <button onClick={() => setShowLibrary(false)}><X size={16} className="text-neutral-400 hover:text-neutral-900" /></button>
                      </div>
                      <div className="max-h-60 overflow-y-auto">
                          {savedRubrics.length === 0 ? (
                              <div className="p-6 text-center text-neutral-400 text-sm italic">
                                  No saved rubrics yet. Save your current rubric to see it here.
                              </div>
                          ) : (
                              savedRubrics.map(r => (
                                  <div key={r.id} onClick={() => loadFromLibrary(r)} className="p-3 border-b border-neutral-50 hover:bg-amber-50 cursor-pointer flex justify-between items-center group">
                                      <div>
                                          <p className="font-bold text-neutral-800 text-sm truncate w-48">{r.title}</p>
                                          <p className="text-xs text-neutral-400">{r.criteria.length} criteria • {r.criteria.reduce((a,c)=>a+c.maxScore,0)} pts</p>
                                      </div>
                                      <button 
                                        onClick={(e) => deleteFromLibrary(r.id, e)}
                                        className="p-1.5 text-neutral-400 hover:text-red-500 hover:bg-red-50 rounded opacity-0 group-hover:opacity-100 transition-opacity"
                                      >
                                          <Trash2 size={14} />
                                      </button>
                                  </div>
                              ))
                          )}
                      </div>
                      <div className="p-3 bg-neutral-50 border-t border-neutral-100">
                          <button 
                            onClick={saveToLibrary}
                            className="w-full py-2 bg-neutral-900 text-amber-500 text-sm font-bold rounded-lg hover:bg-black transition-colors flex justify-center items-center gap-2"
                          >
                              <Save size={14} />
                              Save / Update in Library
                          </button>
                      </div>
                  </div>
              )}
          </div>

          <div className="w-px h-8 bg-neutral-200 mx-1"></div>

          <button
            onClick={handleClear}
            className="flex items-center gap-2 px-4 py-2 text-neutral-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors text-sm font-medium"
            title="Clear all fields"
          >
            <Eraser size={18} />
            Clear
          </button>
          <button 
            onClick={() => fileInputRef.current?.click()}
            disabled={isImporting}
            className="flex items-center gap-2 px-5 py-2 bg-neutral-50 text-neutral-800 rounded-lg hover:bg-neutral-100 transition-colors border border-neutral-200 text-sm font-bold"
          >
            {isImporting ? <Loader2 className="animate-spin" size={18} /> : <Upload size={18} />}
            {isImporting ? 'Parsing...' : 'Import File'}
          </button>
          <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleFileUpload}
            className="hidden" 
            accept="image/*,.txt,.md,.pdf,.docx"
          />
        </div>
      </div>

      {/* Basic Info */}
      <div className="grid grid-cols-1 gap-8 mb-10">
        <div>
          <label className="block text-sm font-bold text-neutral-700 uppercase tracking-wide mb-2">Assignment/Rubric Title</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-5 py-3 bg-white text-black rounded-lg border border-neutral-300 focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none transition-all text-lg font-serif"
            placeholder="e.g., History Essay: The Industrial Revolution"
          />
        </div>

        <div>
           <div className="flex items-center gap-2 mb-2">
             <label className="block text-sm font-bold text-neutral-700 uppercase tracking-wide">Task Instructions / Prompt</label>
             <div className="group relative">
               <Info size={16} className="text-neutral-400 cursor-help" />
               <div className="absolute left-1/2 -translate-x-1/2 bottom-full mb-2 w-72 p-3 bg-neutral-900 text-white text-xs rounded shadow-xl opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-10 leading-relaxed">
                 Providing the original task instructions helps the AI understand the context and grade more accurately.
               </div>
             </div>
           </div>
           <textarea
            value={taskDescription}
            onChange={(e) => setTaskDescription(e.target.value)}
            className="w-full px-5 py-3 bg-white text-black rounded-lg border border-neutral-300 focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none transition-all min-h-[120px] text-base leading-relaxed"
            placeholder="Paste the instructions given to the students here (e.g., 'Write a 500-word essay arguing for...')"
           />
        </div>
      </div>

      {/* Criteria List */}
      <div className="space-y-6 mb-10">
        <h3 className="text-xl font-serif font-bold text-neutral-900 border-b border-neutral-200 pb-2">Scoring Criteria</h3>
        {criteria.map((criterion, index) => (
          <div key={criterion.id} className="p-6 bg-neutral-50 rounded-xl border border-neutral-200 relative group transition-all hover:border-amber-300 hover:shadow-sm">
            <div className="flex justify-between items-start gap-6 mb-4">
              <div className="flex-1">
                <label className="block text-xs font-bold text-neutral-400 uppercase tracking-wider mb-2">Criterion Name</label>
                <input
                  type="text"
                  value={criterion.name}
                  onChange={(e) => updateCriterion(criterion.id, 'name', e.target.value)}
                  className="w-full px-4 py-2 bg-white rounded border border-neutral-300 focus:ring-1 focus:ring-amber-500 focus:border-amber-500 outline-none font-medium"
                  placeholder="e.g., Grammar & Syntax"
                />
              </div>
              <div className="w-32">
                <label className="block text-xs font-bold text-neutral-400 uppercase tracking-wider mb-2">Max Points</label>
                <input
                  type="number"
                  min="1"
                  value={criterion.maxScore}
                  onChange={(e) => updateCriterion(criterion.id, 'maxScore', parseInt(e.target.value) || 0)}
                  className="w-full px-4 py-2 bg-white rounded border border-neutral-300 focus:ring-1 focus:ring-amber-500 focus:border-amber-500 outline-none text-right font-bold text-neutral-900"
                />
              </div>
              <button
                onClick={() => removeCriterion(criterion.id)}
                className="mt-8 text-neutral-300 hover:text-red-500 transition-colors p-2 hover:bg-red-50 rounded-full"
                title="Remove Criterion"
              >
                <Trash2 size={20} />
              </button>
            </div>
            <div>
              <label className="block text-xs font-bold text-neutral-400 uppercase tracking-wider mb-2">Description / Expectations</label>
              <textarea
                value={criterion.description}
                onChange={(e) => updateCriterion(criterion.id, 'description', e.target.value)}
                className="w-full px-4 py-3 bg-white rounded border border-neutral-300 focus:ring-1 focus:ring-amber-500 focus:border-amber-500 outline-none resize-y min-h-[80px] text-sm text-neutral-600 leading-relaxed"
                placeholder="Describe what a full-score response looks like..."
              />
            </div>
          </div>
        ))}
        {criteria.length === 0 && (
            <div className="text-center py-12 text-neutral-400 border-2 border-dashed border-neutral-200 rounded-xl bg-neutral-50/50">
                <p className="font-medium">No criteria defined.</p>
                <p className="text-sm">Add one manually or import a rubric file.</p>
            </div>
        )}
      </div>

      <div className="flex items-center justify-between pt-6 border-t border-neutral-100">
        <button
          onClick={addCriterion}
          className="flex items-center gap-2 text-neutral-900 font-bold hover:text-amber-600 transition-colors px-4 py-2 rounded-lg hover:bg-neutral-50"
        >
          <div className="bg-amber-500 text-white rounded-full p-1">
             <Plus size={16} />
          </div>
          Add Criterion
        </button>
        
        <div className="flex items-center gap-8">
          <div className="text-neutral-500 font-medium">
            Total Points: <span className="text-neutral-900 font-bold text-2xl ml-2">{totalPoints}</span>
          </div>
          <button
            onClick={handleSave}
            disabled={criteria.length === 0}
            className="flex items-center gap-2 bg-neutral-900 text-amber-500 px-8 py-3 rounded-lg font-bold hover:bg-black transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-neutral-900/20 transform hover:-translate-y-0.5"
          >
            <Check size={20} />
            Use this Rubric
          </button>
        </div>
      </div>
    </div>
  );
};
